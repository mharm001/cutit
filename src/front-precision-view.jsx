import { useState } from "react";
import { frontLayout } from "./front-layout.js";
import { frontGaps } from "./front-gaps.js";
import { inchSteps } from "./shop-measure.js";

export function fitLabel(policy, denominator) {
  return policy === "clearance" ? `Cut on 1/${denominator}″ tape marks` : "Keep gaps exact";
}

function GapDrawing({group,layout,region}) {
  const {w,h}=group, pad=Math.max(w,h)*.028;
  return <svg className="gap-drawing" viewBox={`${-pad} ${-pad} ${w+2*pad} ${h+2*pad}`}
    style={{aspectRatio:`${w+2*pad} / ${h+2*pad}`}} role="img" aria-label={`Gap preview highlighting ${region.label.toLowerCase()}`}>
    <rect width={w} height={h} fill="#5c635c"/>
    {layout.faces.filter(f=>!f.exposed).map(f=><g key={f.id}>
      <rect x={f.x} y={f.y} width={f.w} height={f.h}/>
      {f.w>w*.065 && f.h>h*.055 && <text x={f.x+f.w/2} y={f.y+f.h/2} fontSize={Math.min(w*.03,f.w*.20,f.h*.5)}>{f.id}</text>}
    </g>)}
    {layout.bays.map((b,i)=>b.kind==="open" && b.w>w*.07 && <text key={i} className="empty-bay" x={b.x+b.w/2} y={h/2} fontSize={Math.min(w*.03,b.w*.22)}>Open</text>)}
    {region.lines.map(([x1,y1,x2,y2],i)=><line key={i} {...{x1,y1,x2,y2}}/>)}
  </svg>;
}

function GapPreview({group,layout,choices,format}) {
  const regions=frontGaps(group,layout);
  const [picked,setPicked]=useState(null);
  if (!regions.length) return null;
  const outer=group.fronts.perimeter;
  const active=regions.find(r=>r.key===picked) ?? regions.find(r=>r.kind==="outer" && r.size!==outer) ?? regions[0];
  // Use the same enlargement for both fits, including layouts with unusually large reveals.
  const maxGap=Math.max(1/4,...choices.filter(c=>!c.error).flatMap(c=>frontGaps(group,c).map(r=>r.size)));
  return <div className="gap-preview">
    <figure><figcaption>Gap preview <span role="status"> {active.label} · {format(active.size)}</span></figcaption>
      <GapDrawing group={group} layout={layout} region={active}/></figure>
    <div className="gap-key"><h5>Finished gaps</h5><p>Select a gap to locate it · enlarged</p>
      {regions.map(r=><button type="button" key={r.key} aria-pressed={r.key===active.key} onClick={()=>setPicked(r.key)}>
        <span className={`gap-sample ${r.kind}`} aria-hidden="true" style={{"--seam":(r.size/maxGap*55)+"%"}}/>
        <span>{r.label}</span><strong>{format(r.size)}</strong>
      </button>)}
    </div>
  </div>;
}

export function PrecisionNotes({group,layout,format}) {
  const p=layout.precision;
  if (!p) return null;
  const grouped=new Map();
  for (const cut of p.fine) {
    const key=`${cut.axis} ${format(cut.size)}`;
    grouped.set(key,[...(grouped.get(key) ?? []),cut.id]);
  }
  return <ul className="precision-notes">
    {[...grouped].map(([size,ids])=><li key={size}>Fine cut · {ids.join(", ")} · {size}</li>)}
    {p.extras.map((e,i)=><li key={i}>{e.col!=null && `Cabinet ${e.col+1} · `}{e.edge} gap {format(group.fronts.perimeter+e.amount)} (+{format(e.amount)}){p.policy==="gaps" && e.edge==="bottom" ? " to keep Same heights identical at 1/64″ precision" : ""}</li>)}
    {p.openChanges.map(c=><li key={`open${c.col}`}>Cabinet {c.col+1} · open span {format(c.width)} ({c.delta>0?"+":"−"}{format(Math.abs(c.delta))})</li>)}
    {p.conflicts.map((c,i)=><li key={`conflict${i}`}>Cabinet {c.start+1}{c.end!==c.start && `–${c.end+1}`} · {c.message}{c.residual>0 && ` Remainder ${format(c.residual)}.`}</li>)}
    {!p.conflicts.length && !p.fine.length && !p.extras.length && !p.openChanges.length && <li>All cuts land on the selected tape marks with the requested gaps.</li>}
  </ul>;
}

function fitSummary(result,fronts,format) {
  const p=(result.preview ?? result).precision;
  if (result.error) {
    const issue=p?.conflicts[0];
    return issue ? `Cabinet ${issue.start+1}${issue.start===issue.end?"":`–${issue.end+1}`} · ${issue.message}` : result.error;
  }
  const details=[];
  if (p.fine.length) details.push(`${p.fine.length} cut measurement${p.fine.length===1?" falls":"s fall"} between 1/${fronts.increment}″ marks`);
  if (p.extras.length) {
    const edges=[...new Set(p.extras.map(e=>e.edge))].join(" and ");
    const widest=fronts.perimeter + Math.max(...p.extras.map(e=>e.amount));
    details.push(`Up to ${format(widest)} at the ${edges} (requested ${format(fronts.perimeter)})`);
  }
  if (p.openChanges.length) details.push("open span adjusted");
  return details.length ? details.join(" · ") : "All cuts fit with the requested gaps";
}

export function FrontPrecision({caseStock,group,layout,onChange,format}) {
  const f=group.fronts, increment=f.increment || 0, policy=f.fitPolicy ?? "gaps";
  const fits=increment ? Object.fromEntries(["gaps","clearance"].map(k=>[k,k===policy ? layout : frontLayout(group,k,caseStock)])) : {};
  const comparable=increment && Object.values(fits).every(l=>(l.preview ?? l).precision);
  const identical=comparable && !fits.gaps.error && !fits.clearance.error &&
    fits.gaps.bays.every((b,i)=>b.x===fits.clearance.bays[i].x && b.w===fits.clearance.bays[i].w &&
      b.rows.every((h,j)=>h===fits.clearance.bays[i].rows[j]));
  const p=layout.precision;
  return <section className="front-precision" tabIndex={-1} id={`fronts-${group.id}-precision`}>
    <fieldset className="precision-step"><legend>Front cut precision</legend>
      <div className="segmented">{[0,...inchSteps].map(value=>
        <button key={value} aria-pressed={increment===value} onClick={()=>onChange({...f,increment:value})}>{value ? "Nearest 1/"+value+"″" : "Exact"}</button>)}</div>
    </fieldset>
    {layout.preview && <p className="precision-error" role="alert">{layout.error}</p>}
    {comparable && !identical && <fieldset className="fit-select"><legend>Fit preference</legend>
      <div>{Object.entries(fits).map(([k,v])=><label key={k}>
        <input type="radio" name={`fit-${group.id}`} checked={k===policy} disabled={Boolean(v.error)} onChange={()=>onChange({...f,fitPolicy:k})}/>
        <span><b>{fitLabel(k,increment)}</b><small>{fitSummary(v,f,format)}</small></span>
      </label>)}</div></fieldset>}
    {comparable && Object.values(fits).some(v=>v.error) && <details className="fit-notes"><summary>Why this fit is unavailable</summary>
      {Object.entries(fits).filter(([,v])=>v.error).map(([k,v])=><div key={k}><b>{fitLabel(k,increment)}</b>
        <ul className="precision-notes">{v.preview.precision.conflicts.map((c,i)=><li key={i}>Cabinet {c.start+1}{c.end!==c.start && `–${c.end+1}`} · {c.axis} · {c.message}{c.residual>0 && ` Remainder ${format(c.residual)}.`}</li>)}</ul>
      </div>)}</details>}
    {identical && <p className="same-fit" role="status">Both fits give the same cuts and gaps at 1/{increment}″.</p>}
    {layout.faces?.length>0 && <GapPreview group={group} layout={layout} choices={increment ? Object.values(fits) : [layout]} format={format}/>}
    {p && (p.fine.length>0 || p.openChanges.length>0 || p.extras.length>0) && <details className="fit-notes"><summary>Fit details</summary>
      <PrecisionNotes group={group} layout={layout} format={format}/></details>}
  </section>;
}
