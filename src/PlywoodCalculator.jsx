import { BoxEditor, BoxSchedule, MeasuredFaces } from "./box-editor";
import { boxDefaults } from "./box-planner";
import { UnitContext, LengthField, InchPicker, useShopUnits } from "./shop-input";
import { boxTapeIncrement, cutTicketLength, formatLength, shopLength, tapeLength, parseLength, inchMarks, nominalThickness } from "./shop-measure";
import { Fragment, useState, useRef, useMemo, useEffect } from "react";
import "./workshop.css";
import "./inch-fields.css";
import { FrontPrecision, PrecisionNotes, fitLabel } from "./front-precision-view";
import { useDrawingGuide, DrawingLocator, ElevationGuide } from "./drawing-guide";
import { facesToCut, frontLayout, newFronts, baySettings, bandPresets, cabinetWidthAt, measuredWidths } from "./front-layout";
import { passes, stripPack } from "./cut-plan";
import { cabinetDepths, defaultBackFit } from "./cabinet-depth";
import { drawerBox } from "./drawer-box";
import { flushSync } from "react-dom";

const SHEET_W = 96;
const SHEET_H = 48;
const DEFAULT_KERF = 0.125;
const APP_VERSION = "1.2.0";
const selectOnFocus = (e) => e.target.select();

// Round DOWN to nearest 1/16 for cut dimensions
function rd16(v) { return Math.floor(v * 16) / 16; }
// Map actual plywood thickness to standard nominal size label
function nominalSize(t, units = "in") {
  return formatLength(nominalThickness(t), units);
}

// ─── Panel generation (multi-group, always pocket hole) ───
function generatePanelList({ cutScope, cabGroups, fullTop, fullBack, fullBackCov, backStockT, stringerTopW, stringerBackW, stockT, kerf }) {
  const panels = [];
  const back = fullBack ? defaultBackFit(backStockT) : "rails";
  const isInset = back === "inset";

  for (let gi = 0; gi < cabGroups.length; gi++) {
    const grp = cabGroups[gi];
    const grpLabel = String.fromCharCode(65 + gi); // A, B, C...
    const { h: spaceH, d: depth, qty, mult = 1 } = grp;
    const divide = qty || 1;
    const totalCabs = divide * mult;
    const { sideDepth: boxDepth, deckDepth } = cabinetDepths(depth, back, fullBack ? backStockT : stockT);
    const crossH = spaceH;

    const layout = frontLayout(grp,undefined,stockT);
    const measured = measuredWidths(grp);
    if (layout?.error || measured?.error) continue;
    const faces = facesToCut(layout, cutScope);
    const cabinetFaces = Array.from({length:divide}, (_,col) => faces.filter(face=>face.col === col));
    const boxes = !["all","boxes"].includes(cutScope) ? [] : Array.from({length:divide}, (_,col) => drawerBox(grp,stockT,backStockT,fullBack,col,layout));
    for (let i = 0; i < totalCabs; i++) {
      const c = `${grpLabel}${i + 1}`; // A1, A2, B1, B2...

      const col = i % divide;
      const cabinetW = cabinetWidthAt(grp,col,layout,measured);
      const tbW = cabinetW - 2*stockT;
      const box = boxes[col];
      for (const face of cabinetFaces[col]) {
        panels.push({ label: `${c}-${face.id}-Face`, cab: c, type: "face",
          ripDim: face.cutH, crossDim: face.cutW, thickness: stockT });
      }
      if (box?.rows) {
        for (let n = 1; n <= box.count; n++) {
          for (const [part, ripDim, crossDim, thickness] of box.rows[n-1]) {
            panels.push({ label: `${c}-${(layout?.faces ?? []).filter(f=>f.col===col)[n-1]?.id ?? `D${n}`}-${part}`, cab: c, type: "drawer", tapeIncrement:grp.boxPlan ? boxTapeIncrement(grp) : undefined, ripDim, crossDim, thickness });
          }
        }
      }
      if (cutScope !== "all") continue;
      panels.push({ ripDim: boxDepth, crossDim: crossH, label: `${c}-SL`, type: "side", thickness: stockT, cab: c });
      panels.push({ ripDim: boxDepth, crossDim: crossH, label: `${c}-SR`, type: "side", thickness: stockT, cab: c });
      panels.push({ ripDim: deckDepth, crossDim: tbW, label: `${c}-Bot`, type: "topbot", thickness: stockT, cab: c });

      if (fullTop) {
        panels.push({ ripDim: deckDepth, crossDim: tbW, label: `${c}-Top`, type: "topbot", thickness: stockT, cab: c });
      } else {
        panels.push({ ripDim: stringerTopW, crossDim: tbW, label: `${c}-TSF`, type: "stringer", thickness: stockT, cab: c });
        panels.push({ ripDim: stringerTopW, crossDim: tbW, label: `${c}-TSB`, type: "stringer", thickness: stockT, cab: c });
      }

      if (fullBack) {
        const backW = isInset ? tbW : cabinetW;
        // fullBackCov: exact height; otherwise split the kerf difference to allow 2 strips per sheet
        const backH = fullBackCov ? spaceH : rd16(spaceH - kerf / 2);
        panels.push({ ripDim: backH, crossDim: backW, label: `${c}-Bk`, type: "back", thickness: backStockT, cab: c, inset: isInset });
      } else {
        panels.push({ ripDim: stringerBackW, crossDim: tbW, label: `${c}-BST`, type: "stringer", thickness: stockT, cab: c });
        panels.push({ ripDim: stringerBackW, crossDim: tbW, label: `${c}-BSB`, type: "stringer", thickness: stockT, cab: c });
      }
    }
  }
  return panels;
}

// ─── Theme ───
function getTheme(mode) {
  const isBP = mode === "screen";
  return {
    isBP, bg: isBP ? "#0d1b2a" : "#fff", border: isBP ? "#4A90D9" : "#000",
    grid: isBP ? "#1a3a5c" : "#f0f0f0", dim: isBP ? "#4A90D9" : "#555",
    text: isBP ? "#c0d8f0" : "#333", heading: isBP ? "#e0ecfa" : "#111",
    accent: isBP ? "#4A90D9" : "#2a6db5", card: isBP ? "#0d1b2a" : "#fafafa",
    fontFam: "var(--font-ui)",
    rip: isBP ? "#ef8e75" : "#cc0000",
    waste: isBP ? "#ff4444" : "#999", wasteFill: isBP ? "rgba(255,68,68,0.06)" : "#f8f8f8",
    wasteText: isBP ? "#ff6666" : "#aaa", tool: isBP ? "#8ab4e8" : "#555",
    type: {
      face: { fill: isBP ? "rgba(213,164,105,.18)" : "none", stroke: isBP ? "#d7aa75" : "#8b5822", text: isBP ? "#f4cc96" : "#8b5822" },
      drawer: { fill: isBP ? "rgba(99,204,191,.18)" : "none", stroke: isBP ? "#69c7b7" : "#296b61", text: isBP ? "#8be2d4" : "#296b61" },
      side: { fill: isBP ? "rgba(74,144,217,0.18)" : "none", stroke: isBP ? "#4A90D9" : "#2a6db5", text: isBP ? "#6ab0ff" : "#2a6db5" },
      topbot: { fill: isBP ? "rgba(80,184,108,0.18)" : "none", stroke: isBP ? "#50B86C" : "#2d8a48", text: isBP ? "#70d88c" : "#2d8a48" },
      back: { fill: isBP ? "rgba(200,160,60,0.15)" : "none", stroke: isBP ? "#c8a03c" : "#9a7520", text: isBP ? "#e0c060" : "#9a7520" },
      stringer: { fill: isBP ? "rgba(180,130,220,0.18)" : "none", stroke: isBP ? "#a070d0" : "#7050a0", text: isBP ? "#c090f0" : "#7050a0" },
    },
  };
}

// ─── 3D Cabinet Reference ───
const assemblyGuides = new Set(["depth","boxDepth","boxHeight","boxRows","boxRow","clearance","stock","thinStock","top","back","topRail","backRail"]);

function CabinetReference({ isBP, depth, spaceH, cabinetW, fontFam, fullTop, fullBack, drawerHeights = [], guide, guideRow, boxDepth }) {
  const {format:fmtRaw}=useShopUnits();
  const f = fmtRaw;
  const w = 180, h = 140;
  const dimCol = isBP ? "rgba(200,220,255,0.5)" : "#888";
  const sideCol = isBP ? { fill: "rgba(74,144,217,0.3)", stroke: "#4A90D9" } : { fill: "none", stroke: "#2a6db5" };
  const tbCol = isBP ? { fill: "rgba(80,184,108,0.3)", stroke: "#50B86C" } : { fill: "none", stroke: "#2d8a48" };
  const backCol = isBP ? { fill: "rgba(200,160,60,0.25)", stroke: "#c8a03c" } : { fill: "none", stroke: "#9a7520" };
  const strCol = isBP ? { fill: "rgba(180,130,220,0.3)", stroke: "#a070d0" } : { fill: "none", stroke: "#7050a0" };
  const bx = 45, by = 25, bw = 65, bh = 72, dx = 30, dy = -20;

  const depthRatio = Math.min(1,(boxDepth ?? depth)/depth);
  const depthEdge = `l${dx*depthRatio},${dy*depthRatio}`;

  return (
    <svg role="img" aria-label={`Cabinet assembly, ${f(cabinetW)} wide, ${f(spaceH)} high, ${f(depth)} deep`} viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{ display: "block" }}>
      {/* Back panel (drawn first, furthest away) */}
      {fullBack ? (
        <polygon points={`${bx+dx},${by+dy} ${bx+bw+dx},${by+dy} ${bx+bw+dx},${by+bh+dy} ${bx+dx},${by+bh+dy}`}
          fill={backCol.fill} stroke={backCol.stroke} strokeWidth={1.5} />
      ) : (
        <>
          <rect x={bx+dx} y={by+dy} width={bw} height={8} fill={strCol.fill} stroke={strCol.stroke} strokeWidth={1} rx={1} />
          <rect x={bx+dx} y={by+bh+dy-8} width={bw} height={8} fill={strCol.fill} stroke={strCol.stroke} strokeWidth={1} rx={1} />
        </>
      )}
      <text x={bx+bw/2+dx} y={by+bh/2+dy} textAnchor="middle" dominantBaseline="middle"
        fill={fullBack ? backCol.stroke : strCol.stroke} fontSize={7} fontWeight="600" fontFamily={fontFam}>
        {fullBack ? "BACK" : "BK STR"}
      </text>

      {/* Bottom panel */}
      <polygon points={`${bx},${by+bh} ${bx+bw},${by+bh} ${bx+bw+dx},${by+bh+dy} ${bx+dx},${by+bh+dy}`}
        fill={tbCol.fill} stroke={tbCol.stroke} strokeWidth={1.5} />
      <text x={bx+bw/2+dx/2} y={by+bh+dy/2} textAnchor="middle" dominantBaseline="middle"
        fill={tbCol.stroke} fontSize={7} fontWeight="600" fontFamily={fontFam}>BOT</text>

      {/* Top panel or stringers */}
      {fullTop ? (
        <polygon points={`${bx},${by} ${bx+bw},${by} ${bx+bw+dx},${by+dy} ${bx+dx},${by+dy}`}
          fill={tbCol.fill} stroke={tbCol.stroke} strokeWidth={1.5} />
      ) : (
        <>
          <polygon points={`${bx},${by} ${bx+bw},${by} ${bx+bw+4},${by-3} ${bx+4},${by-3}`}
            fill={strCol.fill} stroke={strCol.stroke} strokeWidth={1} />
          <polygon points={`${bx+dx-4},${by+dy+3} ${bx+bw+dx-4},${by+dy+3} ${bx+bw+dx},${by+dy} ${bx+dx},${by+dy}`}
            fill={strCol.fill} stroke={strCol.stroke} strokeWidth={1} />
        </>
      )}
      <text x={bx+bw/2+dx/2} y={by+dy/2+2} textAnchor="middle" dominantBaseline="middle"
        fill={fullTop ? tbCol.stroke : strCol.stroke} fontSize={7} fontWeight="600" fontFamily={fontFam}>
        {fullTop ? "TOP" : "T STR"}
      </text>

      {/* Left side panel */}
      <polygon points={`${bx},${by} ${bx+dx},${by+dy} ${bx+dx},${by+bh+dy} ${bx},${by+bh}`}
        fill={sideCol.fill} stroke={sideCol.stroke} strokeWidth={1.5} />
      <text x={bx+dx/2} y={by+bh/2+dy/2} textAnchor="middle" dominantBaseline="middle"
        fill={sideCol.stroke} fontSize={7} fontWeight="600" fontFamily={fontFam}
        transform={`rotate(-56, ${bx+dx/2}, ${by+bh/2+dy/2})`}>SL</text>

      {/* Right side panel */}
      <polygon points={`${bx+bw},${by} ${bx+bw+dx},${by+dy} ${bx+bw+dx},${by+bh+dy} ${bx+bw},${by+bh}`}
        fill={sideCol.fill} stroke={sideCol.stroke} strokeWidth={1.5} />
      <text x={bx+bw+dx/2} y={by+bh/2+dy/2} textAnchor="middle" dominantBaseline="middle"
        fill={sideCol.stroke} fontSize={7} fontWeight="600" fontFamily={fontFam}
        transform={`rotate(-56, ${bx+bw+dx/2}, ${by+bh/2+dy/2})`}>SR</text>

      {/* Open front face (dashed outline) */}
      <rect x={bx} y={by} width={bw} height={bh} fill="none" stroke={isBP ? "rgba(255,255,255,0.15)" : "#ccc"} strokeWidth={1} strokeDasharray="4,4" />
      <text x={bx+bw/2} y={by+bh/2} textAnchor="middle" dominantBaseline="middle"
        fill={isBP ? "rgba(255,255,255,0.15)" : "#bbb"} fontSize={7} fontFamily={fontFam}>(front)</text>

      {drawerHeights.map((height, i) => {
        const scale = (bh - 6) / drawerHeights.reduce((a,b) => a+b,0);
        const offset = drawerHeights.slice(0,i).reduce((a,b) => a+b,0) * scale;
        const step = height * scale;
        return <rect key={i} x={bx+3} y={by+3+offset} width={bw-6} height={Math.max(0,step-1)}
          className={guide === "boxRows" || guide === "boxHeight" || (guide === "boxRow" && guideRow === i) ? "marked-box" : undefined} fill={isBP ? "#153b42" : "white"} stroke={isBP ? "#69c7b7" : "#296b61"} strokeWidth={1} />;
      })}
      {/* Dimension lines */}
      <line x1={bx} y1={by+bh+10} x2={bx+bw} y2={by+bh+10} stroke={dimCol} strokeWidth={0.5} />
      <line x1={bx} y1={by+bh+7} x2={bx} y2={by+bh+13} stroke={dimCol} strokeWidth={0.5} />
      <line x1={bx+bw} y1={by+bh+7} x2={bx+bw} y2={by+bh+13} stroke={dimCol} strokeWidth={0.5} />
      <text x={bx+bw/2} y={by+bh+20} textAnchor="middle" fill={dimCol} fontSize={7} fontFamily={fontFam}>W={f(cabinetW)}</text>
      <line x1={bx-10} y1={by} x2={bx-10} y2={by+bh} stroke={dimCol} strokeWidth={0.5} />
      <line x1={bx-13} y1={by} x2={bx-7} y2={by} stroke={dimCol} strokeWidth={0.5} />
      <line x1={bx-13} y1={by+bh} x2={bx-7} y2={by+bh} stroke={dimCol} strokeWidth={0.5} />
      <text x={bx-18} y={by+bh/2} textAnchor="middle" dominantBaseline="middle" fill={dimCol} fontSize={7} fontFamily={fontFam}
        transform={`rotate(-90, ${bx-18}, ${by+bh/2})`}>H={f(spaceH)}</text>
      <text x={bx+bw+dx/2+10} y={by+dy/2-4} textAnchor="middle" fill={dimCol} fontSize={7} fontFamily={fontFam}
        transform={`rotate(-35, ${bx+bw+dx/2+10}, ${by+dy/2-4})`}>D={f(depth)}</text>
      {guide && <g className="assembly-guide" data-highlight={guide} aria-hidden="true">
        {["width","column","layout"].includes(guide) && <path d={`M${bx},${by+bh+10}h${bw}`} />}
        {guide==="height" && <path d={`M${bx-10},${by}v${bh}`} />}
        {guide==="boxDepth" && <path d={`M${bx+bw-3},${by+6}${depthEdge}`} />}
        {guide==="depth" && <path d={`M${bx+bw},${by}l${dx},${dy}`} />}
        {guide==="opening" && <rect x={bx} y={by} width={bw} height={bh} />}
        {guide==="clearance" && <path d={`M${bx+2},${by+3}v${bh-6} M${bx+bw-2},${by+3}v${bh-6}`} />}
        {guide==="stock" && <path d={`M${bx},${by}l${dx},${dy}v${bh}l${-dx},${-dy}z`} />}
        {guide==="top" && <path d={`M${bx},${by}h${bw}l${dx},${dy}h${-bw}z`} />}
        {guide==="thinStock" && <path d={`M${bx+4},${by+bh-10}h${bw-8}${depthEdge}h${8-bw}z`} />}
        {guide==="topRail" && <><path d={`M${bx},${by}h${bw}l4,-3h${-bw}z`}/>
          <path d={`M${bx+dx},${by+dy}h${bw}l-4,3h${-bw}z`}/></>}
        {guide==="backRail" && <><rect x={bx+dx} y={by+dy} width={bw} height={8}/>
          <rect x={bx+dx} y={by+dy+bh-8} width={bw} height={8}/></>}
        {guide==="back" && <rect x={bx+dx} y={by+dy} width={bw} height={bh} />}
      </g>}
    </svg>
  );
}

// ─── Dimension helpers ───
function HDim({ x1, x2, y, label, color, fontFam, below = true }) {
  const off = below ? 10 : -10;
  const ty = below ? y + off + 10 : y + off - 4;
  return (<g>
    <line x1={x1} y1={y+off} x2={x2} y2={y+off} stroke={color} strokeWidth={0.7} />
    <line x1={x1} y1={y+off-3} x2={x1} y2={y+off+3} stroke={color} strokeWidth={0.7} />
    <line x1={x2} y1={y+off-3} x2={x2} y2={y+off+3} stroke={color} strokeWidth={0.7} />
    <text x={(x1+x2)/2} y={ty} textAnchor="middle" fill={color} fontSize={8.5} fontFamily={fontFam}>{label}</text>
  </g>);
}
function VDim({ x, y1, y2, label, color, fontFam, right = true }) {
  const off = right ? 10 : -10;
  const tx = right ? x+off+4 : x+off-4;
  return (<g>
    <line x1={x+off} y1={y1} x2={x+off} y2={y2} stroke={color} strokeWidth={0.7} />
    <line x1={x+off-3} y1={y1} x2={x+off+3} y2={y1} stroke={color} strokeWidth={0.7} />
    <line x1={x+off-3} y1={y2} x2={x+off+3} y2={y2} stroke={color} strokeWidth={0.7} />
    <text x={tx} y={(y1+y2)/2} textAnchor={right?"start":"end"} dominantBaseline="middle" fill={color} fontSize={8.5} fontFamily={fontFam}>{label}</text>
  </g>);
}

// Shared strips keep exact labels when their parts request different tape marks.
function stripIncrement(strip) {
  const first=strip.panels[0]?.tapeIncrement;
  return strip.panels.every(part=>part.tapeIncrement===first) ? first : 0;
}

// ─── Rip Step ───
function RipStep({ sheet, sheetNum, scale, theme }) {
  const {format:fmtRaw,formatCut}=useShopUnits();
  const { isBP, bg, border, dim, fontFam, rip, wasteFill, waste, wasteText, type } = theme;
  const f = fmtRaw;
  const sW = sheet.run;
  const sH = (sheet.maxH || SHEET_H);
  const wasteH = Math.max(0,sH - sheet.usedH - sheet.kerf);
  const wasteShow = wasteH > 0.5 ? Math.max(14, Math.min(wasteH * scale, 20)) : 0;
  const croppedH = sheet.usedH * scale + wasteShow;
  const svgW = sW * scale;
  const pad = { left: 8, top: 10, right: 65, bottom: 24 };
  const vbW = svgW + pad.left + pad.right;
  const vbH = croppedH + pad.top + pad.bottom;
  const sheetLabel = fmtRaw(sW);

  return (
    <div className="sheet-blueprint">
      <svg role="img" aria-label={`Sheet ${sheetNum}, strip cutting diagram`} viewBox={`0 0 ${vbW} ${vbH}`} style={{ width: "100%", borderRadius: 4, background: bg, display: "block" }}>
        <g transform={`translate(${pad.left}, ${pad.top})`}>
          <rect x={0} y={0} width={svgW} height={sheet.usedH*scale} fill="none" stroke={border} strokeWidth={1.5} />
          {sheet.strips.map((strip, si) => {
            const sy = strip.y * scale, sh = strip.ripDim * scale;
            const mainType = strip.panels[0]?.type || "side";
            const tc = type[mainType] || type.side;
            const panelTypes = strip.panels.some(p => p.type !== mainType) ? "parts" : mainType === "face" ? "fronts" : mainType === "drawer" ? "drawer parts" : strip.panels[0]?.type === "side" ? "side panels" : strip.panels[0]?.type === "topbot" ? "top/bot panels" : strip.panels[0]?.type === "stringer" ? "stringers" : "back panels";
            return (<g key={si}>
              <rect x={0} y={sy} width={svgW} height={sh} fill={tc.fill} stroke="none" />
              <text x={svgW/2} y={sy+sh/2} textAnchor="middle" dominantBaseline="middle" fill={tc.text} fontSize={sh < 20 ? 9 : 11} fontWeight="600" fontFamily={fontFam}>
                {sheetNum}-{String.fromCharCode(65+si)} — {strip.panels.length}× {panelTypes}
              </text>
            </g>);
          })}
          {sheet.strips.map((strip, si) => {
            const end = strip.y + strip.ripDim;
            if (end >= sH) return null;
            const ry = end * scale;
            return (<g key={`rip-${si}`}>
              <line x1={0} y1={ry} x2={svgW} y2={ry} stroke={rip} strokeWidth={1.5} strokeDasharray="8,5" />
            </g>);
          })}
          {wasteH > 0.5 && (<g>
            <rect x={0} y={sheet.usedH*scale} width={svgW} height={wasteShow} fill={wasteFill} stroke={waste} strokeWidth={0.5} strokeDasharray="4,3" />
            <text x={svgW/2} y={sheet.usedH*scale+wasteShow/2} textAnchor="middle" dominantBaseline="middle" fill={wasteText} fontSize={8} fontFamily={fontFam}>{f(wasteH)} offcut</text>
          </g>)}
          {sheet.strips.map((strip, si) => <VDim key={`vd-${si}`} x={svgW} y1={strip.y*scale} y2={(strip.y+strip.ripDim)*scale} label={formatCut(strip.ripDim,stripIncrement(strip))} color={dim} fontFam={fontFam} />)}
          {wasteH > 0.5 && <VDim x={svgW} y1={sheet.usedH*scale} y2={sheet.usedH*scale+wasteShow} label={f(wasteH)} color={wasteText} fontFam={fontFam} />}
          <HDim x1={0} x2={svgW} y={croppedH} label={sheetLabel} color={dim} fontFam={fontFam} />
        </g>
      </svg>
    </div>
  );
}

// ─── Crosscut Step ───
function CrosscutStep({ strip, sheetWidth, kerf, scale, theme }) {
  const {format:fmtRaw,formatCut}=useShopUnits();
  const { bg, border, dim, fontFam, waste, wasteFill, wasteText, type } = theme;
  const f = fmtRaw;
  const usedW = strip.usedLen;
  const wasteLen = Math.max(0,sheetWidth - usedW - kerf);
  const showW = wasteLen > 0.5 ? Math.min(sheetWidth, usedW + Math.min(wasteLen, 12)) : usedW;
  const stripW = showW * scale;
  const minH = 28;
  const stripH = Math.max(strip.ripDim * scale, minH);
  const pad = { left: 50, top: 22, right: 20, bottom: 22 };
  const mainType = strip.panels[0]?.type || "side";
  const tc = type[mainType] || type.side;
  const vbW = stripW + pad.left + pad.right;
  const vbH = stripH + pad.top + pad.bottom;

  return (
    <div style={{ marginBottom: 6 }}>
      <svg viewBox={`0 0 ${vbW} ${vbH}`} style={{ width: "100%", borderRadius: 4, background: bg, display: "block" }}>
        <g transform={`translate(${pad.left}, ${pad.top})`}>
          <rect x={0} y={0} width={stripW} height={stripH} fill="none" stroke={border} strokeWidth={1.5} />
          {strip.panels.map((p, i) => {
            const tc = type[p.type] || type.side;
            const px = p.stripX * scale, pw = p.crossDim * scale;
            const showDimAbove = pw >= 45;
            const narrow = pw < 40;
            const labelFs = narrow ? 8 : Math.min(11, (pw-4)/(p.label.length*0.6));
            const cx = px + pw / 2, cy = stripH / 2;
            return (<g key={i}>
              <rect x={px} y={0} width={pw} height={stripH} fill={tc.fill} stroke={tc.stroke} strokeWidth={1} />
              {narrow ? (
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fill={tc.text} fontSize={labelFs} fontWeight="600" fontFamily={fontFam}
                  transform={`rotate(-90, ${cx}, ${cy})`}>{p.label}</text>
              ) : (
                <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fill={tc.text} fontSize={labelFs} fontWeight="600" fontFamily={fontFam}>{p.label}</text>
              )}
              {showDimAbove && <HDim x1={px} x2={px+pw} y={0} label={formatCut(p.crossDim,p.tapeIncrement)} color={tc.stroke} fontFam={fontFam} below={false} />}
            </g>);
          })}
          {/* If panels too narrow for individual dims, show one combined label */}
          {strip.panels.length > 0 && strip.panels.every(p => p.crossDim === strip.panels[0].crossDim) && strip.panels[0].crossDim * scale < 45 && (
            <text x={strip.usedLen * scale / 2} y={-8} textAnchor="middle" fill={tc.stroke} fontSize={9} fontFamily={fontFam}>
              {strip.panels.length}× {formatCut(strip.panels[0].crossDim,stripIncrement(strip))} ea
            </text>
          )}
          {wasteLen > 0.5 && (() => {
            const wastePixels = (showW - usedW) * scale;
            const wx = usedW * scale;
            const wcx = wx + wastePixels / 2;
            const wcy = stripH / 2;
            const wasteNarrow = wastePixels < 40;
            return (<g>
              <rect x={wx} y={0} width={wastePixels} height={stripH} fill={wasteFill} stroke={waste} strokeWidth={0.5} strokeDasharray="4,3" />
              {wasteNarrow ? (
                <text x={wcx} y={wcy} textAnchor="middle" dominantBaseline="middle" fill={wasteText} fontSize={7} fontFamily={fontFam}
                  transform={`rotate(-90, ${wcx}, ${wcy})`}>{f(wasteLen)}</text>
              ) : (
                <text x={wcx} y={wcy} textAnchor="middle" dominantBaseline="middle" fill={wasteText} fontSize={8} fontFamily={fontFam}>{f(wasteLen)}</text>
              )}
            </g>);
          })()}
          <VDim x={0} y1={0} y2={stripH} label={formatCut(strip.ripDim,stripIncrement(strip))} color={dim} fontFam={fontFam} right={false} />
          <HDim x1={0} x2={stripW} y={stripH} label={`${f(usedW)} of ${f(sheetWidth)}`} color={dim} fontFam={fontFam} />
        </g>
      </svg>
    </div>
  );
}

// ─── Sheet Steps (2-col layout) ───
function dimensionRuns(items, dimension, formatCut) {
  const runs = [];
  for (const item of items) {
    const last = runs.at(-1);
    const increment=item.panels ? stripIncrement(item) : item.tapeIncrement;
    if (last?.size === item[dimension] && last.increment===increment) last.count++;
    else runs.push({size:item[dimension], increment,count:1});
  }
  return runs.map(({size,count,increment}, i) => <span key={i}>{i > 0 && " · "}<span className="measurement">{count} × {formatCut(size,increment)}</span></span>);
}

function SheetSteps({ sheet, sheetNum, sheetLabel, scale, theme }) {
  const {format:fmtRaw,units}=useShopUnits();
  const cutLabel=(size,increment)=>cutTicketLength(size,units,increment);
  const sn = sheet.isScrap ? `S${sheetNum}` : sheetNum;
  const trimmed = sheet.run < sheet.maxW;
  const first = sheet.crossFirst ? "Crosscut" : "Rip";
  const second = sheet.crossFirst ? "Rip" : "Crosscut";
  const total = sheet.rawW * sheet.rawH;
  const firstStep = sheet.edgeTrim ? 2 : 1;
  const atEdge = (used, capacity) => Math.abs(used - capacity) < 1e-8;
  const ripCuts = passes(sheet.strips.length,sheet.usedH,sheet.maxH);
  return <article className="print-sheet">
    <header className="sheet-heading"><h3>{sheetLabel || `Sheet ${sheetNum}`}</h3><span>{sheet.isScrap ? sheet.scrapLabel : formatLength(sheet.thickness,units) + " plywood"} · {sheet.panels.length} {sheet.panels.length === 1 ? "part" : "parts"} · <b>{sheet.cuts} saw {sheet.cuts === 1 ? "cut" : "cuts"}</b> · {(100*sheet.partArea/total).toFixed(1)}% fill</span></header>
    <div className="sheet-overview"><div className="sheet-instructions">
      {sheet.edgeTrim > 0 && <section><h4>Step 1 · Square all four edges</h4>
        <p>Start with <SizePair width={sheet.rawW} height={sheet.rawH}/> (along × across grain).</p>
        <p>4 cuts · Remove {fmtRaw(sheet.edgeTrim)} per edge, including kerf.</p>
        <p className="cut-measure">Keep <SizePair width={sheet.rawW - 2*sheet.edgeTrim} height={sheet.rawH - 2*sheet.edgeTrim}/></p></section>}
      {trimmed && <section><h4>Step {firstStep} · {second} the full sheet</h4><p className="cut-measure">Keep <SizePair width={sheet.run} height={sheet.maxH}/></p>
        <p>1 cut · Measure {fmtRaw(sheet.run)} along the {fmtRaw(sheet.maxW)} edge.</p></section>}
      <section><h4>Step {firstStep + Number(trimmed)} · {ripCuts ? first + " the strips" : "Use the full width"}</h4><p className="cut-measure">{dimensionRuns(sheet.strips, "ripDim",cutLabel)}</p>
        <p>{ripCuts} {ripCuts === 1 ? "cut" : "cuts"}{atEdge(sheet.usedH,sheet.maxH) && " · Keep the last strip at its remaining width."}</p>
      </section></div>
      <RipStep sheet={sheet} sheetNum={sn} scale={scale} theme={theme} /></div>
    <div className="sheet-steps">
      {sheet.strips.map((strip, si) => <section key={si}>
        <h4>Step {si + firstStep + Number(trimmed) + 1} · {strip.panels.length === 1 && atEdge(strip.usedLen,sheet.run) ? "Label" : second} strip {sn}-{String.fromCharCode(65 + si)}</h4>
        <p className="cut-measure">{dimensionRuns(strip.panels, "crossDim",cutLabel)}</p>
        <p>{passes(strip.panels.length,strip.usedLen,sheet.run)} {(passes(strip.panels.length,strip.usedLen,sheet.run)) === 1 ? "cut" : "cuts"}{atEdge(strip.usedLen,sheet.run) && " · Keep the last part at its remaining length."}</p>
        <CrosscutStep strip={strip} sheetWidth={sheet.run} kerf={sheet.kerf} scale={scale} theme={theme} />
      </section>)}
    </div>
  </article>;
}

// ─── Cut List (summary + per-cabinet) ───
function CutList({ panels }) {
  const {format}=useShopUnits();
  const [view, setView] = useState("cabinet");
  const typeLabels = { face: "Front", drawer: "Drawer", side: "Side", topbot: "Top/Bot", back: "Back", stringer: "Stringer" };
  const byCab = {};
  panels.forEach((p) => { const c = p.cab || "?"; if (!byCab[c]) byCab[c] = []; byCab[c].push(p); });

  const types = {};
  panels.forEach((p) => {
    const key = `${p.crossDim.toFixed(9)}x${p.ripDim.toFixed(9)}_${p.type}_${p.thickness}_${p.tapeIncrement ?? ""}`;
    if (!types[key]) types[key] = { crossDim: p.crossDim, ripDim: p.ripDim, type: p.type, count: 0, thickness: p.thickness, tapeIncrement:p.tapeIncrement };
    types[key].count++;
  });
  const summaryRows = Object.values(types).sort((a, b) => b.crossDim * b.ripDim - a.crossDim * a.ripDim);

  return (
    <div>
      <div className="segmented">
        <button aria-pressed={view === "cabinet"} onClick={() => setView("cabinet")}>By Cabinet</button>
        <button aria-pressed={view === "summary"} onClick={() => setView("summary")}>Summary</button>
      </div>
      {view === "cabinet" ? (
        <div className="cabinet-ledger">
          {Object.entries(byCab).map(([cab, parts]) => <section key={cab}>
            <h3>Cabinet {cab}</h3>
            {parts.map(part => <p key={part.label}><b>{part.label}</b> — <SizePair width={part.crossDim} height={part.ripDim} increment={part.tapeIncrement}/></p>)}
          </section>)}
        </div>
      ) : (
        <table>
          <thead><tr><th>Type</th><th>Dimensions</th><th>Stock</th><th>Qty</th><th>Sq ft</th></tr></thead>
          <tbody>{summaryRows.map((r, i) => (
            <tr key={i}>
              <td>{typeLabels[r.type] || r.type}</td>
              <td><SizePair width={r.crossDim} height={r.ripDim} increment={r.tapeIncrement}/></td>
              <td>{format(r.thickness)}</td>
              <td>{r.count}</td>
              <td>{((r.crossDim * r.ripDim * r.count) / 144).toFixed(2)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}

function ShopChecklist({ panels, projectName, scope, groups }) {
  const {units}=useShopUnits();
  const cabinets = new Map();
  groups.forEach((group,index) => {
    const letter = String.fromCharCode(65+index);
    const count = group.qty || 1;
    for (let i=0; i<count*(group.mult || 1); i++) {
      cabinets.set(letter+(i+1), {opening:`${letter} · ${Math.floor(i/count)+1}`, cabinet:(i%count)+1});
    }
  });
  return <section className="shop-checklist print-only" aria-label="Shop cutting checklist">
    <h2>Cut checklist</h2>
    <p>{projectName && projectName !== "Untitled" && projectName + " · "}{CUT_SCOPES[scope]} · {panels.length} {panels.length === 1 ? "piece" : "pieces"}</p>
    {units==="in" && panels.some(p=>p.tapeIncrement && [p.ripDim,p.crossDim].some(v=>tapeLength(v,units,p.tapeIncrement).startsWith("≈"))) && <p>Drawer boxes · ≈ indicates a rounded tape mark. Parentheses give the calculated cut.</p>}
    {scope!=="boxes" && groups.map((group,index) => group.fronts && <div className="checklist-fit" key={group.id}>
      Group {String.fromCharCode(65+index)} fronts · {group.fronts.increment ?
        `Nearest 1/${group.fronts.increment}″ · ${fitLabel(group.fronts.fitPolicy,group.fronts.increment)}` : "Exact cuts"}
    </div>)}
    <table><thead><tr><th scope="col">Cut</th><th scope="col">Piece ID</th><th scope="col">Opening</th><th scope="col">Cabinet</th><th scope="col">Along grain</th><th scope="col">Across grain</th><th scope="col">Stock thickness</th></tr></thead>
      <tbody>{panels.map(part => <tr key={part.label}>
        <td><input type="checkbox" aria-label={`Cut ${part.label}`}/></td><th scope="row">{part.label}</th>
        <td>{cabinets.get(part.cab).opening}</td><td>{cabinets.get(part.cab).cabinet}</td>
        <td>{cutTicketLength(part.crossDim,units,part.tapeIncrement)}</td><td>{cutTicketLength(part.ripDim,units,part.tapeIncrement)}</td><td>{formatLength(part.thickness,units)}</td>
      </tr>)}</tbody>
    </table>
  </section>;
}

// ─── Scrap Inventory ───
function ScrapMeasure({label, units, value, set, placeholder}) {
  return <div className="inch-entry">
    <label>{label} ({units})<input type="text" inputMode={units==="mm" ? "decimal" : "text"} placeholder={placeholder} value={value}
      onChange={e=>set(e.target.value)} onFocus={selectOnFocus} required /></label>
    {units==="in" && <InchPicker label={label} text={value} onPick={set} min={1/256}/>}
  </div>;
}
function ScrapInventoryUI({ scrap, setScrap, waste, stockT,materials }) {
  const {units,format:f}=useShopUnits();
  const [selectedStock,setSelectedStock]=useState(null);
  const thickness=materials.includes(selectedStock) ? selectedStock : materials.includes(stockT) ? stockT : materials[0] ?? stockT;
  const [addW, setAddW] = useState("");
  const [addH, setAddH] = useState("");
  const w = parseLength(addW,units), h = parseLength(addH,units);
  const validScrap = [w,h].every(n => Number.isFinite(n) && n > 0);
  const addCustom = () => {
    if (validScrap) {
      setScrap((s) => [...s, { id: Date.now(), thickness, w, h, label: `Custom ${s.length + 1}`, source: "Manual" }]);
      setAddW(""); setAddH("");
    }
  };
  // A predicted offcut is only stock after the user has made the cut.
  const remainingWaste = waste.filter(w => !scrap.some(s => s.offcutKey === w.offcutKey));
  const saveWaste = () => setScrap(s => [...s, ...remainingWaste
    .filter(w => !s.some(piece => piece.offcutKey === w.offcutKey))
    .map((w,i) => ({ ...w, id:crypto.randomUUID(), planned:true, label:`Offcut ${s.length+i+1}` }))]);

  return (
    <div className="inventory">
      <div className="section-head"><h2>Scrap inventory</h2></div>
      {waste.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <h3>Planned offcuts</h3>
          <div className="offcut-list">
            {waste.map((w) => (
              <span key={w.id}>
                <SizePair width={w.w} height={w.h}/> <small>({w.source})</small>
              </span>
            ))}
          </div>
          <button disabled={!remainingWaste.length} onClick={saveWaste}>{remainingWaste.length ? "Save planned offcuts" : "Planned offcuts saved"}</button>
        </div>
      )}
      {scrap.length > 0 && <div className="saved-scrap"><h3>Saved pieces</h3>
        <ul>{scrap.map(s => <li key={s.id}>
          <span><b>{s.label}</b> · <SizePair width={s.w} height={s.h}/> · {formatLength(s.thickness ?? stockT,units)} stock</span>
          {s.planned && <button onClick={() => setScrap(pieces=>pieces.map(p => p.id===s.id ? {...p,planned:false} : p))}>Mark as on hand</button>}
          <button aria-label={`Remove ${s.label} from inventory`} onClick={() => setScrap(inv => inv.filter(x => x.id !== s.id))}>Remove</button>
        </li>)}</ul>
      </div>}
      <form className="scrap-entry" onSubmit={event => { event.preventDefault(); addCustom(); }}>
        <fieldset><legend>Add {units==="mm" ? f(thickness) : nominalSize(thickness)} scrap</legend><div>
          {materials.length>1 && <label>Actual scrap thickness<select value={thickness} onChange={e=>setSelectedStock(+e.target.value)}>{materials.map(t=><option key={t} value={t}>{f(t)}</option>)}</select></label>}
          <ScrapMeasure label="Along grain" units={units} placeholder={units==="mm" ? "920" : "36 3/16"} value={addW} set={setAddW}/>
          <ScrapMeasure label="Across grain" units={units} placeholder="20" value={addH} set={setAddH}/>
          <button type="submit" disabled={!validScrap}>Add</button>
        </div></fieldset>
      </form>
    </div>
  );
}

// ─── Fractional input (whole + 1/64 fraction) ───
function WholeNumber({ value, onChange, ...props }) {
  const [empty,setEmpty] = useState(false);
  return <input {...props} type="number" inputMode="numeric" value={empty ? "" : value}
    onFocus={selectOnFocus} onBlur={() => setEmpty(false)} onChange={event => {
      const raw = event.target.value;
      setEmpty(raw === "");
      if (raw !== "") onChange(Math.floor(Number(raw)));
    }} />;
}

function FracInput({ value, onChange, label, min = 0, max = 200, guide }) {
  const {units}=useShopUnits();
  if(units==="mm" || Math.abs(value*64-Math.round(value*64))>1e-8)
    return <LengthField key={units} {...{label,value,onChange,min,max,guide}}/>;
  const ticks = Math.round(value * 64);
  const whole = Math.floor(ticks / 64);
  const fraction = ticks % 64;
  const set = next => onChange(Math.min(max, Math.max(min, next)));
  return <fieldset className="measure" data-guide={guide} data-caption={label}><legend>{label} <span>(in)</span></legend><div>
    <WholeNumber aria-label={label + " whole inches"} value={whole} min="0" max={max}
      onChange={n => set(Math.max(0,n) + fraction/64)} />
    <select aria-label={label + " fraction"} value={fraction} onChange={e => set(whole + Number(e.target.value)/64)}>
      {inchMarks.map((l,i) => <option key={i} value={i}>{i ? l : "—"}</option>)}
    </select></div></fieldset>;
}

function Toggle({ value, onChange, label, guide }) {
  return <label className="check" data-guide={guide} data-caption={label}><input type="checkbox" checked={value} onChange={e => onChange(e.target.checked)} />{label}</label>;
}

function CountInput({ label, value, onChange, max, guide }) {
  // Resize from the start of this edit so typing “12” retains rows beyond the interim “1”.
  const atFocus = useRef(null);
  return <label className="count" data-guide={guide} data-caption={label}
    onFocus={() => { atFocus.current = onChange; }} onBlur={() => { atFocus.current = null; }}>
    {label}<WholeNumber min="1" max={max} value={value}
      onChange={n => (atFocus.current ?? onChange)(Math.min(max, Math.max(1,n)))} /></label>;
}

function SizePair({ width, height,increment }) {
  const {units}=useShopUnits();
  const fmtRaw=n=>cutTicketLength(n,units,increment);
  return <><span className="measurement">{fmtRaw(width)}</span> × <span className="measurement">{fmtRaw(height)}</span></>;
}

function FrontSchedule({ layout, copies, stock, cutScope }) {
  const {format:fmtRaw}=useShopUnits();
  const faces = facesToCut(layout,cutScope);
  if (!faces.length) return null;
  return <div className="front-schedule">
    <h4>Face cutting list</h4>
    <p>Width × height · {fmtRaw(stock)} plywood · quantities include all sets</p>
    <table><thead><tr><th>Face</th><th>Finished</th><th>Plywood cut</th><th>Qty</th></tr></thead>
      <tbody>{faces.map(p => <tr key={p.id}><th>{p.id}</th><td><SizePair width={p.w} height={p.h}/></td>
        <td><SizePair width={p.cutW} height={p.cutH}/></td><td>{copies}</td></tr>)}</tbody>
    </table>
  </div>;
}

function DrawerSizing({ mode, count, targets, fitted, fallback, onMode, onTargets, boxes = false }) {
  const {format:fmtRaw}=useShopUnits();
  if (count < 2) return null;
  const requested = Array.from({length:count}, (_,i) => targets?.[i] ?? fitted?.[i] ?? fallback);
  const labels = [["golden","Golden ratio"],["same","Same"],["custom","Custom"]];
  return <div className="drawer-sizing" data-guide={boxes ? "boxRows" : "rows"} data-caption={boxes ? "Drawer box heights" : "Drawer face heights"}>
    <fieldset><legend>Drawer sizing</legend><div className="segmented">{labels.map(([id,label]) =>
      <button key={id} type="button" aria-pressed={mode === id || (mode === "equal" && id === "same")}
        onClick={() => onMode(id,requested)}>{label}</button>)}</div></fieldset>
    {mode === "golden" && <p>Each row is about 1.618× taller than the one above.</p>}
    {(mode === "same" || mode === "equal") && <p>All {boxes ? "box sides" : "finished faces"} have the same height.</p>}
    {mode === "custom" && <>
      <p>{boxes ? "Enter side heights. They fit to the total set by the average side height and the cabinet opening." :
        "Enter finished heights, top to bottom. Fitted heights share any excess or shortfall after gaps."}</p>
      <div className="target-rows">{requested.map((value,i) => <div key={i} data-row={i} data-guide={boxes ? "boxRow" : "row"} data-caption={`Row ${i+1} · ${boxes ? "Box side height" : "Finished face height"}`}>
        <FracInput label={`Row ${i+1} requested`} value={value}
          onChange={v => onTargets(requested.map((h,j) => i === j ? v : h))} />
        {fitted && <div className="fitted-height"><span>Fitted</span><b>{fmtRaw(fitted[i])}</b></div>}
      </div>)}</div>
    </>}
    {mode !== "equal" && !labels.some(([id]) => id === mode) && <p>Using the saved row heights. Select a sizing method to change them.</p>}
  </div>;
}

function SetupDisclosure({reveal,className,children}) {
  const details=useRef(null);
  useEffect(()=>{
    if (reveal) details.current.open=true;
  },[reveal]);
  return <details ref={details} className={className}>{children}</details>;
}

function FaceEditor({ resizeRows,plan, onPlan, cutScope, group, groupLetter, stock, onChange, col, selectBay, layout, guide, caption, guideCol, guideRow, drawingRef }) {
  const {format:fmtRaw}=useShopUnits();
  const f = group.fronts;
  const bays = baySettings(group);
  const bay = bays[col];
  const geometry = layout.bays?.[col];
  const set = (key,value) => onChange({ ...f, [key]:value });
  const edit = patch => onChange({ ...f,
    bays: bays.map((b,i) => i === col ? { ...b, ...patch } : b) });
  const [row,setRow] = useState(0);
  const choose = (column, index = 0) => { selectBay(column); setRow(index); };
  const detailCol = guide.kind === "column" ? guideCol : col;
  const detailRow = guide.kind === "row" ? guideRow : row;
  const editingRow=Math.min(row,bay.heights.length-1);
  const drawing = layout.preview ?? layout;
  const conflicts = layout.preview?.precision.conflicts ?? [];
  const cabinetFaces = drawing.faces?.filter(p => p.col === detailCol) ?? [];
  const active = cabinetFaces.find(p => p.row === detailRow) ?? cabinetFaces[0];
  const faceLabel = face => (bays[face.col].kind === "drawers" ? "Drawer " : "") + face.id + (group.mult > 1 ? ` × ${group.mult}` : "");
  const kinds = { drawers:"Drawers", door:"Door", open:"Open" };
  const cabinetLabel = (b,i) => {
    const width = group.widthMode === "custom" && layout.bays ? fmtRaw(layout.bays[i].caseWidth) + " · " : "";
    return width + (b.kind === "drawers" ? `${b.heights.length} drawer${b.heights.length === 1 ? "" : "s"}` : kinds[b.kind]);
  };
  function reviewField(field) {
    if (layout.col != null) choose(layout.col);
    requestAnimationFrame(()=>{
      const section=document.getElementById(`fronts-${group.id}`);
      const scope=section.closest(".cab-group");
      const target=field==="layout" ? scope.querySelector(".width-mode button") ?? scope.querySelector(".layout-counts input") :
        section.querySelector(`[data-guide="${field}"] :is(input,select)`);
      if (!target) return;
      const disclosure=target.closest("details");
      if (disclosure) disclosure.open=true;
      target.focus();
    });
  }
  const boxOnly=cutScope==="boxes" && !!group.boxPlan;
  const picker=bays.length > 4 ? <label className="cabinet-picker count" data-guide="column" data-caption="Selected cabinet">Select cabinet
      <select value={col} onChange={e=>choose(Number(e.target.value))}>{bays.map((b,i)=>
        <option key={i} value={i}>Cabinet {i+1} · {cabinetLabel(b,i)}</option>)}</select>
    </label> : <nav className="bay-picker" aria-label={`Select cabinet in Group ${groupLetter}`}>{bays.map((b,i) =>
      <button key={i} data-guide="column" data-column={i} data-caption={`Cabinet ${i+1}`} aria-pressed={i === col} onClick={() => choose(i)}>Cabinet {i+1}<small>{cabinetLabel(b,i)}</small></button>)}</nav>;
  const boxEditor=group.boxPlan && ["all","boxes"].includes(cutScope) && bay.kind==="drawers" &&
      <BoxEditor key={col} group={group} col={col} row={editingRow} count={bay.heights.length} plan={plan}
        onPlan={onPlan} onPick={v=>choose(col,v)}/>;
  const LayoutPanel=boxOnly ? SetupDisclosure : Fragment;
  return <section id={`fronts-${group.id}`} className="faces" aria-label={`Cabinet layout for Group ${groupLetter}`}>
    {boxOnly && <>{picker}{boxEditor}
      {bay.kind!=="drawers" && <p>This cabinet has {bay.kind==="door" ? "a door" : "an open bay"}. Choose a drawer cabinet or change the front type below.</p>}
    </>}
    <LayoutPanel {...(boxOnly ? {className:"shop-disclosure face-layout-settings",reveal:!!layout.error || bay.kind!=="drawers"} : {})}>
      {boxOnly && <summary>Drawer faces &amp; layout <small>{cabinetLabel(bay,col)}</small></summary>}
    <header className="faces-heading"><h4>Front fit</h4><span>All cabinets in Group {groupLetter}</span></header>
    <details className="face-sizing" id={`fronts-${group.id}-gaps`} open={location.hash === `#fronts-${group.id}-gaps` || undefined}><summary><span>Gaps & banding</span><small>{f.gap===f.perimeter ? `${fmtRaw(f.gap)} gaps` : `${fmtRaw(f.gap)} between fronts · ${fmtRaw(f.perimeter)} outside`} · {fmtRaw(layout.band ?? (f.band === "custom" ? f.measured : bandPresets[f.band]))} banding per edge</small></summary>
      <div className="fields"><FracInput guide="gap" label="Gap between fronts" value={f.gap} onChange={v => set("gap",v)} />
        <FracInput guide="perimeter" label="Outer gap per edge" value={f.perimeter} onChange={v => set("perimeter",v)} />
        <label className="count" data-guide="band" data-caption="Banding + glue per edge">Banding + glue per edge<select value={f.band} onChange={e => set("band",e.target.value)}>
          <option value="pvc">PVC + glue · 1/16″</option><option value="iron">Iron-on · 1/32″</option>
          <option value="custom">Measured thickness…</option><option value="bare">Bare edges · 0″</option></select></label>
        {f.band === "custom" && <FracInput guide="band" label="Measured buildup" value={f.measured} onChange={v => set("measured",v)} />}
      </div></details>
    {layout.error && !layout.preview && !measuredWidths(group)?.error && <div className="front-fit-error">
      <p role="alert">{layout.error}</p>
      {layout.field && <button onClick={()=>reviewField(layout.field)}>{{
        perimeter:"Adjust outer gap", band:"Review banding", rows:`Edit cabinet ${layout.col+1} drawer count`, layout:"Review cabinet widths"
      }[layout.field]}</button>}
    </div>}
    <FrontPrecision caseStock={stock} group={group} layout={layout} onChange={onChange} format={fmtRaw}/>
    <header className="faces-heading cabinet-fronts-heading"><h4>Cabinet fronts</h4>
      <a href={`#fronts-${group.id}-precision`} aria-label={`Change front cut precision for Group ${groupLetter}`}>Precision · {f.increment ? `1/${f.increment}″` : "Exact"}</a></header>
    {!boxOnly && picker}
    <div className="face-workbench">
      {drawing.bays && <div className="front-drawing"><div className="drafting-surface">
        <div className="drawing-caption"><span role="status">{guide.kind && !assemblyGuides.has(guide.kind) ? caption : "Front elevation"}</span><span>{groupLetter} · {fmtRaw(group.h)} high</span></div>
        <div className="elevation-frame" style={{maxWidth:`calc(44svh * ${group.w/group.h})`}}><div className="dimension-width"><span>{fmtRaw(group.w)}</span></div>
        <div className="elevation" ref={drawingRef} style={{aspectRatio: `${group.w} / ${group.h}`}} role="group" aria-label="Front elevation">
          {drawing.faces.map(p => <button key={p.id} tabIndex={p.id === active?.id ? 0 : -1} aria-pressed={p.id === active?.id} data-conflict={conflicts.some(c=>p.col>=c.start && p.col<=c.end) || undefined} data-door={drawing.bays[p.col].kind === "door" || undefined} aria-label={`Inspect ${p.id}, cabinet ${p.col+1}`}
            style={{left:(100*p.x/group.w)+"%",top:(100*p.y/group.h)+"%",width:(100*p.w/group.w)+"%",height:(100*p.h/group.h)+"%"}}
            onClick={() => choose(p.col,p.row)}>{p.id}</button>)}
          {drawing.bays.map((b,i) => b.kind === "open" && <button key={i} className="open-bay" tabIndex={i === col ? 0 : -1} aria-pressed={i === col}
            style={{left:(100*b.x/group.w)+"%",top:(100*f.perimeter/group.h)+"%",width:(100*b.w/group.w)+"%",height:(100*(group.h-2*f.perimeter)/group.h)+"%"}}
            onClick={() => choose(i)}>Open</button>)}
          <ElevationGuide group={group} layout={drawing} kind={guide.kind} column={guideCol} row={guideRow} />
        </div>
        </div></div><div className="front-detail">{layout.preview ? <p>Dashed fronts need a different fit. <a href={`#fronts-${group.id}-precision`}>Review precision</a> to calculate cut sizes.</p> : active?.exposed ? <p>Exposed box front · see Drawer boxes for its dimensions.</p> : active ? <>
          <div className="selected-front">{cabinetFaces.length > 1 ?
            <select aria-label={`Inspect face in cabinet ${detailCol+1}`} value={active.row} onChange={e=>choose(detailCol,Number(e.target.value))}>
              {cabinetFaces.map(face=><option key={face.id} value={face.row}>{faceLabel(face)}</option>)}
            </select> : <b>{faceLabel(active)}</b>}<span>Width × height</span></div>
          <dl className="face-dimensions" aria-live="polite" aria-atomic="true"><div><dt>Finished size</dt><dd><SizePair width={active.w} height={active.h}/></dd></div>
            <div><dt>Plywood cut size</dt><dd><SizePair width={active.cutW} height={active.cutH}/></dd></div></dl>
          <p>{layout.band ? `Banding + glue adds ${fmtRaw(layout.band)} per edge.` : "Bare edges"}</p>
        </> : <p>Cabinet {detailCol+1} · {fmtRaw(layout.bays[detailCol].caseWidth)} cabinet width</p>}</div>
      </div>}
      <div className="face-controls"><h5>Cabinet {col+1} settings</h5>
        <div className="fields"><label className="count" data-guide="column" data-caption={`Cabinet ${col+1} · Front type`}>Front type<select value={bay.kind} onChange={e => edit(e.target.value === "drawers" ? {kind:"drawers",distribution:"golden"} : {kind:e.target.value})}>
          {Object.entries(kinds).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        </div>
        {bay.kind === "drawers" && <>
          <CountInput guide="rows" label="Drawer count" value={bay.heights.length} max={20}
            onChange={n=>resizeRows(col,n)} />
          <DrawerSizing mode={bay.distribution} count={bay.heights.length} targets={bay.heights} fitted={geometry?.rows}
            fallback={Math.round(group.h*64/bay.heights.length)/64}
            onMode={(distribution,heights) => edit(distribution === "custom" ? {distribution,heights} : {distribution})}
            onTargets={heights => edit({heights})} />
          <MeasuredFaces onPick={v=>choose(col,v)} bays={bays} col={col} row={editingRow} layout={layout} group={group} onChange={onChange}/>
          {bay.distribution==="same" && geometry?.rows.some(h=>Math.abs(h-geometry.rows[0])>1e-8) && <p>Measured dimensions require different finished heights in this stack.</p>}
          {geometry?.extraBottom > 0 && <p>Extra bottom clearance: {fmtRaw(geometry.extraBottom)}.</p>}
          {geometry && bay.distribution !== "custom" && <p className="row-values">Finished heights, top to bottom<br/><b>{geometry.rows.map(fmtRaw).join(" · ")}</b></p>}
        </>}
      </div>
    </div>
    </LayoutPanel>
    {!boxOnly && boxEditor}
    {layout.faces?.length > 0 && <FrontSchedule cutScope={cutScope} layout={layout} copies={group.mult || 1} stock={stock} />}
  </section>;
}

function CabinetGroup({ onSeparate, cutScope, group, letter, onChange, onRemove, stock, backStock, fullBack, fullTop, theme }) {
  const {format:fmtRaw,units}=useShopUnits();
  const { qty = 1, mult = 1, drawer } = group;
  const [selectedBay, selectBay] = useState(() => group.fronts ? Math.max(0,baySettings(group).findIndex(b => b.kind === "drawers")) : 0);
  const guide = useDrawingGuide();
  const drawingRef = useRef(null);
  const assemblyRef = useRef(null);
  const col = Math.min(selectedBay, qty - 1);
  const layout = frontLayout(group,undefined,stock);
  const measured = measuredWidths(group);
  const width = cabinetWidthAt(group,col,layout,measured);
  const guideCol = Math.min(Number(guide.control?.dataset.column ?? col),qty-1);
  const guideRow = Number(guide.control?.dataset.row ?? 0);
  const caption = guide.control?.dataset.caption ?? "";
  const assembly = assemblyGuides.has(guide.kind);
  const reference = assembly || !layout?.bays ? assemblyRef : drawingRef;
  const set = (key, value) => onChange({ ...group, [key]: value });
  const setDrawer = (key, value) => set("drawer", { ...drawer, [key]: value });
  const boxes = Array.from({length:qty}, (_,i) => drawerBox(group,stock,backStock,fullBack,i,layout));
  const box = boxes[col];
  const boxError = boxes.find(b => b?.error);
  const totalBoxes = boxes.reduce((sum,b) => sum+(b?.count ?? 0),0)*mult;
  const custom = group.widthMode === "custom";
  const narrow = Array.from({length:qty}, (_,i) =>
    cabinetWidthAt(group,i,layout,measured)).findIndex(w=>w <= 2*stock);
  const resize = v => {
    const widths = group.cabinetWidths?.slice(0,v);
    if (custom && v<qty && widths?.length===v && widths.every(w=>w!=null)
        && widths.reduce((a,b)=>a+b,0)!==group.w) widths[v-1]=null;
    onChange({...group,qty:v,widthMode:v===1 ? "equal" : group.widthMode,cabinetWidths:widths,
      fronts:group.fronts && {...group.fronts,bays:baySettings(group).slice(0,v)}});
  };
  const updateWidth = (i,value) => set("cabinetWidths", Array.from({length:qty}, (_,j) =>
    i === j ? value : group.cabinetWidths?.[j] ?? null));
  const counts = <div className="layout-counts"><div className="fields">
    <CountInput guide="layout" label="Cabinets per opening" value={qty} onChange={resize} max={50} />
    <CountInput guide="opening" label="Identical openings" value={mult} onChange={v => set("mult",v)} max={20} /></div>
    {qty > 1 && <fieldset className="width-mode" data-guide="layout" data-caption="Cabinet widths"><legend>Cabinet widths</legend><div className="segmented">
      <button aria-pressed={!custom && !(group.fronts?.fitCases && !group.widthMode)} onClick={() => set("widthMode","equal")}>Equal widths</button>
      <button aria-pressed={custom} onClick={() => onChange({...group,widthMode:"custom",
        cabinetWidths:group.cabinetWidths ?? (group.fronts?.fitCases && layout?.bays ?
          layout.bays.map((b,i) => i === qty-1 ? null : Math.round(b.caseWidth*64)/64) : [])})}>Custom widths</button></div>
      {!group.widthMode && group.fronts?.fitCases && <p>Using this project’s saved front widths.</p>}
    </fieldset>}
    {custom && <div className="cabinet-widths"><p>Measure each cabinet from outside edge to outside edge. Auto shares the remaining opening.</p>
      <div>{Array.from({length:qty},(_,i) => {
        const fixed = group.cabinetWidths?.[i] != null;
        const value = group.cabinetWidths?.[i] ?? measured?.widths?.[i] ?? (!measured ? cabinetWidthAt(group,i,layout,measured) : null);
        return <div key={i} className="cabinet-width" data-guide="column" data-column={i} data-caption={`Cabinet ${i+1} width`}><div>{group.fronts ? <b>Cabinet {i+1}</b> : <button aria-pressed={col === i} onClick={() => selectBay(i)}>Cabinet {i+1}</button>}<label className="check"><input type="checkbox" checked={!fixed}
          aria-label={`Auto width for cabinet ${i+1}`} onChange={e => updateWidth(i,e.target.checked ? null : value ?? 1)} />Auto</label></div>
          {fixed ? <FracInput label={`Cabinet ${i+1} width`} value={value} onChange={v => updateWidth(i,v)} /> :
            <span>{value != null ? fmtRaw(value) : "—"}</span>}</div>;
      })}</div>{measured?.error && <p role="alert">{measured.error} {measured.balance !== undefined && (measured.balance === 0 ? "No width remains for the Auto cabinets." : `Measured widths are ${fmtRaw(Math.abs(measured.balance))} ${measured.balance>0 ? "short" : "over"}.`)}</p>}</div>}
  </div>;
  const boxCol = assembly && guide.kind.startsWith("box") && !boxes[col]?.heights ?
    boxes.findIndex(b=>b?.heights) : guideCol;
  const cabinetImage = <CabinetReference isBP={theme.isBP} depth={group.d} spaceH={group.h}
    cabinetW={measured?.widths?.[boxCol] ?? width} drawerHeights={boxes[boxCol]?.heights} fontFam="var(--font-ui)"
    fullTop={fullTop} fullBack={fullBack} boxDepth={box?.length ?? drawer?.depth} guide={assembly ? guide.kind : undefined} guideRow={guideRow} />;
  let x = 0;
  const plainLayout = {faces:[],bays:Array.from({length:qty},(_,i)=>{
    const w = measured?.widths?.[i] ?? group.w/qty;
    const bay = {x,w};
    x+=w;
    return bay;
  })};
  const guideImage = assembly ? cabinetImage :
    <ElevationGuide mini group={group} layout={layout?.bays ? layout : plainLayout} kind={guide.kind}
      column={guideCol} row={guideRow} />;
  const compact=cutScope==="boxes" && !!group.boxPlan;
  const CabinetSetup=compact ? SetupDisclosure : Fragment;
  return <article className="cab-group" {...guide.events}>
    <DrawingLocator control={guide.control} reference={reference} caption={caption}>{guideImage}</DrawingLocator>
    <div className="group-title"><h3 id={`group-${group.id}`} tabIndex={-1}>Group {letter}</h3><span>{qty * mult} cabinet{qty * mult === 1 ? "" : "s"} · {mult} opening{mult === 1 ? "" : "s"}</span>
      {cutScope==="all" && group.boxPlan && baySettings(group)[col]?.kind==="drawers" && <a href={`#boxes-${group.id}`}>View drawer box cuts</a>}</div>
    <CabinetSetup {...(compact ? {className:"shop-disclosure case-setup",reveal:!!measured?.error} : {})}>
    {compact && <summary>Cabinet dimensions &amp; copies <small>{fmtRaw(group.w)} overall</small></summary>}
    <div className={cutScope === "all" ? "group-grid" : "group-fields"}><div className="group-fields">
      <div className="fields"><FracInput guide="width" label={cutScope==="boxes" ? "Overall outside width" : "Opening width"} value={group.w} onChange={v => set("w",v)} min={1} />
        <FracInput guide="height" label="Height" value={group.h} onChange={v => set("h",v)} min={1} />
        {["all","boxes"].includes(cutScope) && <FracInput guide="depth" label="Depth" value={group.d} onChange={v => set("d",v)} min={1} />}</div>
      {!group.fronts && counts}
    </div>{cutScope === "all" && <figure className="blueprint" ref={assemblyRef}>
      {guide.kind && !assembly && !layout?.bays ? guideImage : cabinetImage}<figcaption>{guide.kind && (assembly || !layout?.bays) ? caption : `Cabinet ${letter}${col+1} · ${fmtRaw(width)} wide`}</figcaption></figure>}</div>
    {cutScope === "all" && narrow >= 0 && <p role="alert">Cabinet {narrow+1} is too narrow for the cabinet stock.</p>}
    {group.fronts && counts}
    </CabinetSetup>
    {group.fronts && <FaceEditor resizeRows={(column,n)=>{
      const bays=baySettings(group);
      const current=bays[column];
      const keep=(values,limit)=>Object.fromEntries(Object.entries(values ?? {}).filter(([i])=>Number(i)<limit));
      bays[column]={...current,heights:Array.from({length:n},(_,i)=>current.heights[i] ?? null),
        fixedHeights:keep(current.fixedHeights,n),seams:keep(current.seams,n-1)};
      const plan=group.boxPlan, survey=plan?.bays?.[column];
      onChange({...group,fronts:{...group.fronts,bays},...(survey && {boxPlan:{...plan,bays:{...plan.bays,[column]:{...survey,rows:keep(survey.rows,n)}}}})});
    }} plan={box} onPlan={p=>set("boxPlan",p)} guide={guide} caption={caption} guideCol={guideCol} guideRow={guideRow} drawingRef={drawingRef} layout={layout} cutScope={cutScope} group={group} groupLetter={letter} stock={stock} col={col} selectBay={selectBay} onChange={v => set("fronts",v)} />}
    {["all","boxes"].includes(cutScope) && drawer && !group.boxPlan && <section className="drawer-editor"><h4>Drawer boxes</h4>

      <p>{totalBoxes} in Group {letter} · shared construction settings</p>
      <div className="fields">{!group.fronts && <CountInput guide="boxRows" label="Drawers per cabinet" value={drawer.count} max={20} onChange={v => setDrawer("count",v)} />}
        <FracInput guide="boxDepth" label="Box depth" value={drawer.depth} onChange={v => setDrawer("depth",v)} />
        <FracInput guide="thinStock" label="Drawer bottom stock (actual)" value={drawer.bottomStock ?? backStock} min={1/64} onChange={v => setDrawer("bottomStock",v)} />
        <FracInput guide="boxHeight" label={box?.count === 1 ? "Box side height" : "Average box side height"} value={drawer.height} onChange={v => setDrawer("height",v)} />
        <FracInput guide="clearance" label="Slide clearance per side" value={drawer.clearance} onChange={v => setDrawer("clearance",v)} /></div>
      {!group.fronts && <DrawerSizing boxes mode={drawer.distribution ?? "equal"} count={drawer.count}
        targets={drawer.targets} fitted={box?.heights} fallback={drawer.height}
        onMode={(distribution,targets) => set("drawer", { ...drawer, distribution, targets })}
        onTargets={targets => setDrawer("targets", targets)} />}
      {box?.heights && box.count > 1 && <p>Cabinet {col+1} box side heights, top to bottom · {box.heights.map(fmtRaw).join(" · ")}</p>}
      <p>Butt joints · {formatLength(stock,units)} walls · {formatLength(drawer.bottomStock ?? backStock,units)} applied bottom. Check clearance against your slides.</p>
      {boxError ? <p role="alert">{boxError.error}</p> : box && <b>Cabinet {col+1} outside box width {fmtRaw(box.width)}</b>}
    </section>}
    <div className="group-actions">{!group.fronts && <button onClick={() => set("fronts",drawer ? { ...newFronts(), distribution:drawer.distribution ?? "equal", heights: Array.from({length:drawer.count}, (_,i) => drawer.distribution === "custom" ? drawer.targets?.[i] ?? drawer.height : null) } : newFronts())}>+ Add front layout</button>}{cutScope === "all" && !group.boxPlan && (!group.fronts || drawer) && <button onClick={() => set("drawer", drawer ? null : { count: group.fronts?.heights?.length ?? 1, distribution:"golden", height: 4, depth: Math.min(18, rd16(group.d - (fullBack ? backStock : stock))), clearance: 0.5, bottomStock: 1/2 })}>{drawer ? "Remove drawers" : "+ Add drawer boxes"}</button>}
    {["all","boxes"].includes(cutScope) && <button onClick={()=>{
      if (!group.boxPlan) onChange({...group,fronts:group.fronts ?? newFronts(),boxPlan:boxDefaults(stock,drawer ? drawer.bottomStock ?? backStock : undefined)});
      else if (window.confirm(`Remove the slide plan for Group ${letter}? This clears the measured openings, slide positions and box settings for every cabinet in the group.`))
        set("boxPlan",null);
    }}>{group.boxPlan ? "Remove slide plan" : "Plan boxes from slides"}</button>}
    {group.mult>1 && <button onClick={onSeparate}>Separate one opening</button>}
    {group.fronts && !group.boxPlan && <button onClick={() => set("fronts",null)}>Remove front layout</button>}
    {onRemove && <button onClick={onRemove}>Remove group</button>}</div>
  </article>;
}

// ─── Project persistence ───
const STORAGE_KEY = "plycalc_projects";
const CUT_SCOPES = { boxes:"Drawer boxes only", all: "Full project", drawers: "Drawer faces only", fronts: "Doors + drawer faces" };
const DEFAULT_PROJECT = {
  cutScope: "all",
  name: "Untitled",
  cabGroups: [{ id: 1, w: 60, h: 24, d: 23.5, qty: 3, mult: 1 }],
  stockT: 45 / 64,
  backStockT: 1 / 4,
  kerf: DEFAULT_KERF,
  fullTop: false,
  fullBack: false,
  fullBackCov: false,
  stringerTopW: 4,
  stringerBackW: 4,
  useScrap: false,
  scrapInventory: [],
};

const hasStorage = (() => { try { localStorage.setItem("__test", "1"); localStorage.removeItem("__test"); return true; } catch { return false; } })();
function loadProjects() {
  if (!hasStorage) return [];
  try { const raw = localStorage.getItem(STORAGE_KEY); return raw ? JSON.parse(raw) : []; }
  catch { return []; }
}
function saveProjects(projects) {
  if (!hasStorage) return;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(projects)); } catch {}
}

// ─── Main App ───
export default function PlywoodCalculator() {
  const [projects, setProjects] = useState(() => loadProjects());
  const [activeId, setActiveId] = useState(null); // null = unsaved new project
  const example = new URLSearchParams(window.location.search).get("example");
  const precisionExample = example === "precision";
  const offcutExample = example === "offcuts";
  const boxExample = example==="drawer-boxes";
  const bothSides = boxExample || example === "both-sides" || precisionExample || offcutExample;
  const sketch = bothSides || example === "drawer-faces";
  const [cutScope,setCutScope] = useState(boxExample ? "boxes" : bothSides ? "fronts" : "all");
  const [projectName, setProjectName] = useState("Untitled");
  const [cabGroups, setCabGroups] = useState(() => sketch ? [{ ...DEFAULT_PROJECT.cabGroups[0],
    ...(boxExample && {boxPlan:{...boxDefaults(),length:18}}),
    w: 59.875, h: 23.75, mult: 2, fronts: { ...newFronts(), gap: bothSides ? 1/16 : 1/8, ...(precisionExample && {band:"iron",increment:8}), door: "left", distribution:"golden", heights: [null, null, null] }
  }] : DEFAULT_PROJECT.cabGroups);
  const [units,setUnits]=useState("in");
  const fmtRaw=n=>shopLength(n,units);
  const [stockT, setStockT] = useState(45 / 64);
  const [backStockT, setBackStockT] = useState(1 / 4);
  const [kerf, setKerf] = useState(DEFAULT_KERF);
  const [edgeTrim, setEdgeTrim] = useState(offcutExample ? 1/8 : 0);
  const [fullTop, setFullTop] = useState(false);
  const [fullBack, setFullBack] = useState(false);
  const [fullBackCov, setFullBackCov] = useState(false);
  const [stringerTopW, setStringerTopW] = useState(4);
  const [stringerBackW, setStringerBackW] = useState(4);
  const [useScrap, setUseScrap] = useState(offcutExample);
  const [scrapInventory, setScrapInventory] = useState(() => offcutExample ? [43,47].map((h,i) =>
    ({ id:i+1, thickness:45/64, w:48, h, label:`48″ × ${h}″ offcut`, source:"Manual" })) : []);
  const [page, setPage] = useState(!boxExample && bothSides && !location.hash.startsWith("#fronts-") ? "plan" : "setup");
  const settingsGuide = useDrawingGuide();
  const settingsRef = useRef(null);
  const [isPrintMode, setIsPrintMode] = useState(false);
  const printRef = useRef(null);

  // The browser can resolve the fragment before React mounts the drawer view.
  useEffect(() => {
    const id=window.location.hash.slice(1) || (boxExample ? "boxes-1" : "");
    if (!/^(boxes|brackets)-\d+$/.test(id)) return;
    const frame=requestAnimationFrame(()=>document.getElementById(id)?.scrollIntoView({block:"start"}));
    return ()=>cancelAnimationFrame(frame);
  }, [boxExample]);

  // Sync projects list to localStorage
  useEffect(() => { saveProjects(projects); }, [projects]);

  const getProjectState = () => ({
    name: projectName, units, cutScope, cabGroups, stockT, backStockT, kerf, edgeTrim,
    fullTop, fullBack, fullBackCov, stringerTopW, stringerBackW, useScrap, scrapInventory,
  });

  const applyProject = (proj) => {
    setUnits(proj.units==="mm" ? "mm" : "in");
    setCutScope(Object.hasOwn(CUT_SCOPES,proj.cutScope) ? proj.cutScope : "all");
    setProjectName(proj.name || "Untitled");
    const back = proj.backStockT ?? DEFAULT_PROJECT.backStockT;
    // Freeze the old shared thickness before allowing the back to change.
    setCabGroups((proj.cabGroups || DEFAULT_PROJECT.cabGroups).map(group=>
      group.drawer && group.drawer.bottomStock == null
        ? {...group, drawer:{...group.drawer, bottomStock:back}} : group));
    setStockT(proj.stockT ?? DEFAULT_PROJECT.stockT);
    setBackStockT(back);
    setKerf(proj.kerf ?? DEFAULT_KERF);
    setEdgeTrim(proj.edgeTrim ?? 0);
    setFullTop(proj.fullTop ?? false);
    setFullBack(proj.fullBack ?? false);
    setFullBackCov(proj.fullBackCov ?? false);
    setStringerTopW(proj.stringerTopW ?? 4);
    setStringerBackW(proj.stringerBackW ?? 4);
    setUseScrap(proj.useScrap ?? false);
    setScrapInventory(proj.scrapInventory || []);
  };

  const handleSave = () => {
    const state = getProjectState();
    if (activeId) {
      setProjects((ps) => ps.map((p) => p.id === activeId ? { ...state, id: activeId, savedAt: Date.now() } : p));
    } else {
      const id = Date.now();
      setProjects((ps) => [...ps, { ...state, id, savedAt: Date.now() }]);
      setActiveId(id);
    }
  };

  const handleLoad = (id) => {
    const proj = projects.find((p) => p.id === id);
    if (proj) { applyProject(proj); setActiveId(id); }
  };

  const handleNew = () => {
    applyProject(DEFAULT_PROJECT);
    setActiveId(null);
  };

  const handleDelete = (id) => {
    setProjects((ps) => ps.filter((p) => p.id !== id));
    if (activeId === id) setActiveId(null);
  };

  const updateGroup = (id, grp) => setCabGroups((gs) => gs.map((g) => g.id === id ? grp : g));
  const removeGroup = (id) => setCabGroups((gs) => gs.filter((g) => g.id !== id));
  const addGroup = () => setCabGroups((gs) => [...gs, { id: Date.now(), w: 30, h: 24, d: 23.5, qty: 3, mult: 1 }]);

  const totalCabinets = cabGroups.reduce((a, g) => a + (g.qty || 1) * (g.mult || 1), 0);

  const panels = useMemo(() => generatePanelList({
    cutScope, cabGroups, fullTop, fullBack, fullBackCov, backStockT, stringerTopW, stringerBackW, stockT, kerf,
  }), [cutScope, cabGroups, fullTop, fullBack, fullBackCov, backStockT, stringerTopW, stringerBackW, stockT, kerf]);

  const thickGroups = useMemo(() => {
    const g = {};
    panels.forEach((p) => { const key = p.thickness.toFixed(9); if (!g[key]) g[key] = []; g[key].push(p); });
    return g;
  }, [panels]);

  const packedByThick = useMemo(() => {
    const result = {};
    for (const [thick, pnls] of Object.entries(thickGroups)) {
      const scrap = useScrap ? scrapInventory.filter(piece => !piece.planned && (piece.thickness ?? stockT).toFixed(9) === thick) : [];
      result[thick] = stripPack(pnls, SHEET_W, SHEET_H, kerf, scrap, edgeTrim);
    }
    return result;
  }, [thickGroups, useScrap, scrapInventory, kerf, edgeTrim, stockT]);

  const allSheets = useMemo(() => Object.entries(packedByThick).flatMap(([thick, sheets]) => (sheets || []).map((s) => ({ ...s, thickness: parseFloat(thick) }))), [packedByThick]);
  const failedStock = Object.keys(packedByThick).find(thick=>packedByThick[thick] === null);
  const packingError = failedStock !== undefined;
  const unplaced = packingError && thickGroups[failedStock].find(p =>
    p.crossDim > SHEET_W - 2*edgeTrim || p.ripDim > SHEET_H - 2*edgeTrim || p.crossDim <= 0 || p.ripDim <= 0);


  const mainSheets = allSheets.filter((s) => s.thickness === +stockT.toFixed(9) && !s.isScrap);
  const scrapSheets = allSheets.filter((s) => s.isScrap && s.panels.length);
  const backSheets = allSheets.filter((s) => s.thickness !== +stockT.toFixed(9) && !s.isScrap);

  const allWaste = [...scrapSheets,...mainSheets,...backSheets].flatMap((sheet,si) => {
    const name = sheet.isScrap ? sheet.scrapLabel : `Sheet ${si-scrapSheets.length+1}`;
    return sheet.offcuts.filter(o=>o.w>=2 && o.h>=2).map((o,i) => ({
      ...o, id:`${si}-${i}`, thickness:sheet.thickness, source:`${name}, ${o.source}`,
      offcutKey:JSON.stringify([sheet.scrapId ?? si,sheet.thickness,o.source,o.w,o.h]),
    }));
  });

  const scale = isPrintMode ? 2.6 : 3.0;
  const mode = isPrintMode ? "print" : "screen";
  const theme = getTheme(mode);
  const { text: textColor, heading: headingColor, accent: accentColor, card: cardBg, fontFam } = theme;

  useEffect(() => {
    const start = () => flushSync(() => setIsPrintMode(true));
    const end = () => {
      if (printRef.current) delete printRef.current.dataset.printLayout;
      setIsPrintMode(false);
    };
    window.addEventListener("beforeprint",start);
    window.addEventListener("afterprint",end);
    return () => {
      window.removeEventListener("beforeprint",start);
      window.removeEventListener("afterprint",end);
    };
  }, []);
  const handlePrint = layout => {
    printRef.current.dataset.printLayout = layout;
    window.print();
  };

  const groupErrors = cabGroups.map(group => {
    const layout = frontLayout(group,undefined,stockT);
    const measured = measuredWidths(group);
    if (measured?.error || layout?.error) return measured?.error || layout.error;
    if (["all","boxes"].includes(cutScope)) {
      for (let col=0;col<(group.qty || 1);col++) {
        const box=drawerBox(group,stockT,backStockT,fullBack,col,layout);
        if (box?.error) return `Cabinet ${col+1} · ${box.error}`;
        if (cutScope==="all" && cabinetWidthAt(group,col,layout,measured)<=2*stockT)
          return `Cabinet ${col+1} needs room for both cabinet sides.`;
      }
    }
    return null;
  });
  const invalidGroup = groupErrors.findIndex(Boolean);
  const blockedGroup = cabGroups[invalidGroup];
  const blockedFit = blockedGroup && frontLayout(blockedGroup,undefined,stockT)?.preview;
  const back = fullBack ? defaultBackFit(backStockT) : "rails";
  const isInset = back === "inset";
  const emptyCut = cutScope !== "all" && panels.length === 0;
  const sheetCount = mainSheets.length + backSheets.length;
  const thickLabel = size => nominalSize(size, units);
  const stockLabel = size => nominalThickness(size) === size ? thickLabel(size) :
    `${thickLabel(size)} (${formatLength(size,units)})`;
  const stockGuide = ["kerf","scrap","edgeTrim"].includes(settingsGuide.kind);
  const settingsImage = stockGuide ? <svg viewBox="0 0 150 65" role="img" aria-label={settingsGuide.control?.dataset.caption}>
    <rect x="5" y="8" width="140" height="49" fill="#dcd2bc" stroke="#495954"/>
    {settingsGuide.kind !== "edgeTrim" && <path d="M92 8v49" stroke="#182c34" strokeWidth="4"/>}
    {settingsGuide.kind === "edgeTrim" ? <rect x="8" y="11" width="134" height="43" fill="none" stroke="#a23b16" strokeWidth="5"/> : settingsGuide.kind === "kerf" ? <path d="M92 8v49" stroke="#a23b16" strokeWidth="4"/> :
      <rect x="95" y="9" width="49" height="47" fill="#e6b06e" stroke="#923916" strokeWidth="2"/>}
  </svg> : <CabinetReference isBP depth={cabGroups[0]?.d ?? 24} spaceH={cabGroups[0]?.h ?? 24}
    cabinetW={cabGroups[0] ? cabGroups[0].w/(cabGroups[0].qty || 1) : 24} fullTop={fullTop} fullBack={fullBack}
    fontFam="var(--font-ui)" guide={settingsGuide.kind} />;
  return (
    <UnitContext.Provider value={units}><main className="workshop" ref={printRef}>
      <style>{`
        @media print {
          body { background: #fff !important; }
          .no-print { display: none !important; }
          .print-section-break { page-break-before: always; }
          .print-sheet { break-inside: auto; page-break-inside: auto; }
          #root > main { background: #fff !important; color: #333 !important; }
          #root div { background-color: transparent !important; border-color: #ddd !important; }
          #root div[style] { color: #333 !important; font-family: var(--font-ui) !important; }
          #root h1, #root h2, #root h3 { color: #111 !important; }
          #root span, #root label, #root p { color: inherit !important; }
          #root svg { background: #fff !important; }
          #root svg text { font-family: var(--font-ui) !important; }
          #root input, #root select { background: #fff !important; color: #222 !important; border-color: #ccc !important; }
          .workshop { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }

      `}</style>

      <div className="workspace">
        <header className="mast"><div className="brand"><img src={`${import.meta.env.BASE_URL}icon-192.png`} width="36" height="36" alt="" /><strong>CutIt</strong><span>Plywood cut calculator</span></div>
          <a className="planner-link no-print" href={import.meta.env.BASE_URL + "planner/"} target="_blank" rel="noopener">Cabinet planner <span aria-hidden="true">↗</span></a>
          <details className="project-menu no-print"><summary>Projects</summary><div>
            <label>Project name<input value={projectName} onChange={e => setProjectName(e.target.value)} /></label>
            <button onClick={handleSave}>{activeId ? "Save project" : "Save new project"}</button><button onClick={handleNew}>New project</button>
            {projects.length > 0 && <select aria-label="Load project" value={activeId || ""} onChange={e => handleLoad(+e.target.value)}>
              <option value="">Load project…</option>{projects.map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select>}
            {activeId && <button onClick={() => handleDelete(activeId)}>Delete project</button>}
          </div></details>
        </header>
        <div className="project-heading">{projectName && projectName !== "Untitled" && <h1>{projectName}</h1>}
          <div className="project-toolbar"><div className="project-totals"><span><b>{totalCabinets}</b> {totalCabinets === 1 ? "cabinet" : "cabinets"}</span><span><b>{invalidGroup < 0 ? panels.length : "—"}</b> {cutScope === "boxes" ? "box parts" : cutScope === "all" ? "panels" : "faces"}</span><span><b>{invalidGroup < 0 && !packingError ? sheetCount : "—"}</b> {sheetCount === 1 ? "sheet" : "sheets"} to buy</span></div>
        <div className="scope-bar no-print"><label>Units<select value={units} onChange={e=>setUnits(e.target.value)}><option value="in">Inches</option><option value="mm">Millimeters</option></select></label><label>Parts to cut<select value={cutScope} onChange={e=>setCutScope(e.target.value)}>
          {Object.entries(CUT_SCOPES).map(([id,label]) => <option value={id} key={id}>{label}</option>)}</select></label></div></div></div>
        <nav className="page-nav no-print" aria-label="Project views">{[["setup","Cabinet setup"],["plan","Cut plan"],["materials","Materials"]].map(([id,label]) =>
          <button key={id} aria-current={page === id ? "page" : undefined} onClick={() => setPage(id)}>{label}</button>)}</nav>

        <section className="no-print" hidden={page !== "setup"}>
          <div className="section-head"><h2>Cabinet groups</h2><button onClick={addGroup}>+ Add group</button></div>
          {cabGroups.map((group,index) => <CabinetGroup cutScope={cutScope} key={group.id} group={group} letter={String.fromCharCode(65+index)}
            onSeparate={()=>setCabGroups(gs=>[...gs.map(g=>g.id===group.id ? {...g,mult:g.mult-1} : g),{...group,mult:1,id:Date.now()}])}
            onChange={g => updateGroup(group.id,g)} onRemove={cabGroups.length > 1 ? () => removeGroup(group.id) : null}
            stock={stockT} backStock={backStockT} fullBack={fullBack} fullTop={fullTop} theme={theme} />)}
          <details className="settings" {...settingsGuide.events}><summary>Project settings <span>Stock, kerf & construction</span></summary>
          <div className="fields"><FracInput guide="stock" label="Cabinet stock (actual)" value={stockT} onChange={setStockT} />
            <FracInput guide="back" label="Cabinet back stock (actual)" value={backStockT} onChange={setBackStockT} />
            <FracInput guide="kerf" label="Saw kerf" value={kerf} onChange={setKerf} />
            <FracInput guide="edgeTrim" label="Squaring trim per edge" value={edgeTrim} onChange={setEdgeTrim} /></div>
          <p>Enter the total removed from each edge of every sheet and offcut, including kerf. Use 0 for stock already square.</p>
          {/* Row 3: Toggles */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", paddingTop: 14, borderTop: isPrintMode ? "1px solid #ddd" : "1px solid #1a3a5c" }}>
            <Toggle value={fullTop} onChange={setFullTop} guide="top" label="Full Top" theme={theme} />
            <Toggle value={fullBack} onChange={setFullBack} guide="back" label="Full Back" theme={theme} />
            {fullBack && (
              <>
                <span style={{ fontSize: 11, color: isPrintMode ? "#888" : "#4a6a8a", fontFamily: fontFam }}>
                  {formatLength(backStockT,units)} {isInset ? "(inset)" : "(outside)"}
                </span>
                <Toggle value={fullBackCov} onChange={setFullBackCov} guide="back" label="Full Coverage" theme={theme} />
                {!fullBackCov && (
                  <span style={{ fontSize: 11, color: isPrintMode ? "#888" : "#4a6a8a", fontFamily: fontFam }}>
                    back H: {fmtRaw(rd16(cabGroups[0]?.h - kerf / 2))}
                  </span>
                )}
              </>
            )}
            <Toggle value={useScrap} onChange={setUseScrap} guide="scrap" label="Use Scrap" theme={theme} />
          </div>
          {/* Stringer widths (only when not full top/back) */}
          {(!fullTop || !fullBack) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end", marginTop: 12 }}>
              {!fullTop && <FracInput value={stringerTopW} onChange={setStringerTopW} guide="topRail" label="Top stringer width" theme={theme} min={1} max={12} />}
              {!fullBack && <FracInput value={stringerBackW} onChange={setStringerBackW} guide="backRail" label="Back stringer width" theme={theme} min={1} max={12} />}
            </div>
          )}
          {/* Keep the guide in flow so blur cannot move the next control mid-click. */}
          <figure className="settings-guide" ref={settingsRef}>{settingsImage}<figcaption role="status">{settingsGuide.control?.dataset.caption ?? "Cabinet construction"}</figcaption></figure>
          <DrawingLocator control={settingsGuide.control} caption={settingsGuide.control?.dataset.caption} reference={settingsRef}>{settingsImage}</DrawingLocator>
          </details>
        </section>
        {invalidGroup >= 0 && page !== "setup" && <div>
          <p role="alert">Group {String.fromCharCode(65+invalidGroup)} · {groupErrors[invalidGroup]}</p>
          <button onClick={()=>{
            setPage("setup");
            requestAnimationFrame(()=>document.getElementById(blockedFit ? `fronts-${blockedGroup.id}-precision` : `group-${blockedGroup.id}`)?.focus());
          }}>{blockedFit ? "Review precision" : "Edit Group "+String.fromCharCode(65+invalidGroup)}</button>
        </div>}
        {invalidGroup < 0 && emptyCut && page !== "setup" && <section>
          <p>No {cutScope === "boxes" ? "drawer boxes" : cutScope === "drawers" ? "drawer faces" : "fronts"} in this layout yet.</p>
          <button onClick={() => setPage("setup")}>Edit cabinet setup</button>
        </section>}
        {invalidGroup < 0 && packingError && <p role="alert">{unplaced ? `${unplaced.label} (${fmtRaw(unplaced.crossDim)} × ${fmtRaw(unplaced.ripDim)})` : "The parts"} cannot fit the available stock in this grain direction{edgeTrim > 0 && ` after removing ${fmtRaw(edgeTrim)} per edge`}.</p>}
        {invalidGroup < 0 && !packingError && !emptyCut && <>
        <section className={page === "materials" ? "view" : "view print-only"}>
        <section className="material-list"><div className="section-head"><h2>Sheets to buy</h2></div>
          {[...new Set(allSheets.filter(sheet=>!sheet.isScrap).map(sheet=>sheet.thickness))].map(thickness=>
            <label key={thickness}><input type="checkbox"/><span><strong>{allSheets.filter(sheet=>!sheet.isScrap && sheet.thickness===thickness).length} ×</strong> {thickLabel(thickness)} plywood</span><small>{nominalThickness(thickness)!==thickness && `Actual ${formatLength(thickness,units)} · `}{units==="mm" ? "2438.4 × 1219.2 mm" : "4 × 8 ft"}</small></label>)}
          {sheetCount===0 && <p>All parts fit on saved scrap.</p>}
        </section>

        <div className="no-print">
          <ScrapInventoryUI key={units} materials={[...new Set(panels.map(p=>p.thickness))]} stockT={stockT} scrap={scrapInventory} setScrap={setScrapInventory} waste={allWaste} />
        </div>

        </section>
        {cutScope === "all" && <section className="print-only">
        {/* Cabinet reference for the printed plan */}
        <div style={{ background: cardBg, borderRadius: 8, padding: "16px 20px", marginBottom: 28, border: isPrintMode ? "1px solid #ddd" : "1px solid #1a3a5c" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: headingColor, fontFamily: fontFam }}>Cabinet Reference</div>
            <span style={{ fontSize: 11, color: isPrintMode ? "#888" : "#4a6a8a", fontFamily: fontFam }}>Pocket hole · Stock {stockLabel(stockT)}{fullBack ? ` · Back ${stockLabel(backStockT)}${!isInset ? " (outside)" : " (inset)"}` : ""}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: cabGroups.length === 1 ? "1fr" : "1fr 1fr", gap: 12 }}>
            {cabGroups.flatMap((grp, gi) => {
              const layout = frontLayout(grp,undefined,stockT);
              const measured = measuredWidths(grp);
              return Array.from({length:grp.qty || 1}, (_,col) => {
                const gl = String.fromCharCode(65 + gi);
                const fd = fmtRaw;
                const mult = grp.mult || 1;
                const cabW = cabinetWidthAt(grp,col,layout,measured);
                const tbW = cabW - 2 * stockT;
                const { sideDepth: boxD, deckDepth } = cabinetDepths(grp.d, back, fullBack ? backStockT : stockT);
                return (
                  <div key={`${grp.id}-${col}`} style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 12px", background: isPrintMode ? "#f8f8f8" : "#0a1525", borderRadius: 6, border: isPrintMode ? "1px solid #e0e0e0" : "1px solid #1a3a5c" }}>
                    <CabinetReference isBP={!isPrintMode} depth={grp.d} spaceH={grp.h} cabinetW={cabW} drawerHeights={drawerBox(grp,stockT,backStockT,fullBack,col,layout)?.heights} fontFam={fontFam} fullTop={fullTop} fullBack={fullBack} />
                    <div style={{ fontSize: 11, color: textColor, fontFamily: fontFam, lineHeight: 1.9 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: headingColor, fontFamily: fontFam, marginBottom: 4 }}>Group {gl} · Cabinet {col+1} <span style={{ fontWeight: 400, fontSize: 11, color: isPrintMode ? "#888" : "#4a6a8a" }}>×{mult}</span> <span style={{ fontWeight: 400, fontSize: 11, color: isPrintMode ? "#888" : "#4a6a8a" }}>({fd(cabW)} ea)</span></div>
                      <div><span style={{ color: isPrintMode ? "#2a6db5" : "#6ab0ff" }}>Side</span> {fd(boxD)} × {fd(grp.h)}</div>
                      <div><span style={{ color: isPrintMode ? "#2d8a48" : "#70d88c" }}>{fullTop ? "Top/Bot" : "Bot"}</span> {fd(tbW)} × {fd(deckDepth)}</div>
                      {!fullTop && <div><span style={{ color: isPrintMode ? "#7050a0" : "#c090f0" }}>Top Str</span> {fd(tbW)} × {fd(stringerTopW)} ×2</div>}
                      {fullBack && <div><span style={{ color: isPrintMode ? "#9a7520" : "#e0c060" }}>Back</span> {fd(isInset ? tbW : cabW)} × {fd(fullBackCov ? grp.h : rd16(grp.h - kerf / 2))}</div>}
                      {!fullBack && <div><span style={{ color: isPrintMode ? "#7050a0" : "#c090f0" }}>Back Str</span> {fd(tbW)} × {fd(stringerBackW)} ×2</div>}
                    </div>
                  </div>
                );
              });
            })}
          </div>
        </div>

        </section>}
        <section className={page === "plan" ? "view" : "view print-only"}>
          <div className="section-head"><h2>Cut plan</h2><div className="print-actions no-print"><button onClick={() => handlePrint("checklist")}>Print checklist</button>
            <button onClick={() => handlePrint("full")}>Print cut sheets</button></div></div>
        {allSheets.length > 1 && <p>{allSheets.reduce((sum,s) => sum+s.cuts,0)} saw cuts across {allSheets.length} sheets and scrap pieces.</p>}
        {scrapSheets.length > 0 && (
          <div style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: headingColor, fontFamily: fontFam, marginBottom: 14 }}>Scrap Sheets Used</h2>
            {scrapSheets.map((sheet, i) => (
              <SheetSteps key={`scrap-${i}`} sheet={sheet} sheetNum={i + 1} sheetLabel={`Scrap Sheet ${i + 1}`} scale={scale} theme={theme} />
            ))}
          </div>
        )}

        {mainSheets.length > 0 && (
          <div className="plan-section">
            <h3>{thickLabel(stockT)} plywood</h3>
            <p className="plan-context">
              {edgeTrim ? "Square each sheet before cutting parts." : "Assumes square reference edges."} Saw kerf {fmtRaw(kerf)}. {panels.some(p => p.type === "face") ? "Face widths run along the sheet grain." : "Cabinet widths include the two case sides."}
            </p>
            {mainSheets.map((sheet, i) => (
              <SheetSteps key={i} sheet={sheet} sheetNum={i + 1} scale={scale} theme={theme} />
            ))}
          </div>
        )}

        {backSheets.length > 0 && (
          <div className="print-section-break" style={{ marginBottom: 32 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, color: headingColor, fontFamily: fontFam, marginBottom: 4 }}>
              Additional plywood
            </h2>
            <p style={{ fontSize: 12, color: isPrintMode ? "#888" : "#4a6a8a", fontFamily: fontFam, marginBottom: 14 }}>Cut each sheet from the thickness shown.</p>
            {backSheets.map((sheet, i) => (
              <SheetSteps key={i} sheet={sheet} sheetNum={mainSheets.length + i + 1} scale={scale} theme={theme} />
            ))}
          </div>
        )}

        {cabGroups.map((group,i) => group.fronts && facesToCut(frontLayout(group,undefined,stockT),cutScope).length > 0 && <section key={group.id}>
          <h3>Group {String.fromCharCode(65+i)} · Fronts</h3>
          {!!group.fronts.increment && <div><p>Front cut precision · 1/{group.fronts.increment}″ · {fitLabel(group.fronts.fitPolicy,group.fronts.increment)}</p>
            <PrecisionNotes group={group} layout={frontLayout(group,undefined,stockT)} format={fmtRaw}/></div>}
          <FrontSchedule cutScope={cutScope} layout={frontLayout(group,undefined,stockT)} copies={group.mult || 1} stock={stockT} /></section>)}
        {["all","boxes"].includes(cutScope) && cabGroups.flatMap((g,gi)=>g.boxPlan ? Array.from({length:g.qty},(_,col)=>{
          const box=drawerBox(g,stockT,backStockT,fullBack,col,frontLayout(g,undefined,stockT));
          const ids=Array.from({length:g.mult ?? 1},(_,i)=>String.fromCharCode(65+gi)+(i*g.qty+col+1));
          return <BoxSchedule key={g.id+"-"+col} plan={box} title={ids.join(" / ")+" · Slide installation heights"}/>;
        }) : [])}
        {/* Cut List */}
        <div className="no-print cut-list">
          <h2>Cut list</h2>
          <CutList panels={panels} />
        </div>

        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", padding: "12px 0", borderTop: isPrintMode ? "1px solid #ddd" : "1px solid #1a3a5c", fontSize: 12, color: isPrintMode ? "#555" : "#4a6a8a", fontFamily: fontFam }}>
          {[
            ...(cutScope === "all" ? [
            { color: isPrintMode ? "#2a6db5" : "#4A90D9", label: "Side Panels" },
            { color: isPrintMode ? "#2d8a48" : "#50B86C", label: "Top/Bottom" },
            { color: isPrintMode ? "#7050a0" : "#a070d0", label: "Stringers" },
            { color: isPrintMode ? "#9a7520" : "#c8a03c", label: "Back Panels" }] : []),
            ...(panels.some(p => p.type === "face") ? [{ color: theme.type.face.stroke, label: "Fronts" }] : []),
            ...(panels.some(p => p.type === "drawer") ? [{ color: theme.type.drawer.stroke, label: "Drawer boxes" }] : []),
            { color: isPrintMode ? "#cc0000" : "#ef8e75", label: "Strip cut", dash: true },
          ].map(({ color, label, dash }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
              {dash ? <svg width={18} height={14}><line x1={0} y1={7} x2={18} y2={7} stroke={color} strokeWidth={1.5} strokeDasharray="4,3" /></svg>
                : <div style={{ width: 14, height: 14, borderRadius: 2, border: `2px solid ${color}` }} />}
              <span>{label}</span>
            </div>
          ))}
        </div>
        </section>
        <ShopChecklist panels={panels} projectName={projectName} scope={cutScope} groups={cabGroups}/>
        </>}
      </div>
      <div className="app-version no-print">
        CutIt v{APP_VERSION}
      </div>
    </main></UnitContext.Provider>
  );
}
