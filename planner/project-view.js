import { showReview } from "./review.js";
import {
  boxGaps,
  framePanels,
  frontPositions,
  pieceGroups,
  shopParts,
} from "./parts.js";
import { sheetPlans, showOnSheet } from "./sheets.js";
import { checked } from "./storage.js";
import { materialKey } from "./stock.js";
import {
  boardFaces,
  drawerWalls,
  lockingSeam,
  rabbetCutNote,
  rectangle,
} from "../src/drawer-corner.js";
import { formatLength, inchSteps } from "../src/shop-measure.js";
import {
  hasFace,
  caseSize,
  units,
  markName,
  frontStock,
  spaceDepth,
  closedDepth,
  depth,
  allowance,
  stock,
  gap,
  band,
  height,
  run,
  repeats,
  measure,
  onMark,
  tape,
  tapePrecision,
} from "./layout.js";

const $ = (id) => document.getElementById(id);
function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}
function svg(tag, attributes, text) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

// x runs left to right, y towards the back, z up from the cabinet floor.
function drawing(aria, slope = 0.42) {
  const image = svg("svg", {
    role: "img",
    "aria-label": aria,
    preserveAspectRatio: "xMidYMid meet",
  });
  const limits = [Infinity, Infinity, -Infinity, -Infinity];
  const project = ([x, y, z]) => [x + 0.36 * y, -z - slope * y];
  function prism(shape, z, h, colors, dx = 0, dy = 0) {
    boardFaces(shape, z, h).forEach((corners, i) => {
      if (!corners) return;
      const points = corners.map(([x, y, z]) => project([x + dx, y + dy, z]));
      for (const [a, b] of points) {
        limits[0] = Math.min(limits[0], a);
        limits[1] = Math.min(limits[1], b);
        limits[2] = Math.max(limits[2], a);
        limits[3] = Math.max(limits[3], b);
      }
      image.append(
        svg("polygon", {
          points: points.map((p) => p.join(",")).join(" "),
          fill: colors[i],
          stroke: "#535646",
          "stroke-width": i === 2 && corners.length > 4 ? 0.055 : 0.12,
          "stroke-linejoin": "round",
        }),
      );
    });
  }
  function panel(x, y, z, w, d, h, colors) {
    if (Math.min(w, d, h) > 0) prism(rectangle(x, y, w, d), z, h, colors);
  }
  return {
    panel,
    prism,
    finish() {
      const [x, y, X, Y] = limits,
        padding = 1.1;
      image.setAttribute(
        "viewBox",
        [
          x - padding,
          y - padding,
          X - x + 2 * padding,
          Y - y + 2 * padding,
        ].join(" "),
      );
      return image;
    },
  };
}
const carcass = ["#c8b99a", "#b6a688", "#ebe0c9"],
  faceWood = ["#dba76e", "#bc8555", "#efc89b"],
  baseWood = ["#d5c4a1", "#bdae8d", "#eee5ce"];
function surface(group) {
  const color = "var(--" + group + "-tone)";
  return [
    color,
    "color-mix(in srgb, " + color + " 79%, black)",
    "color-mix(in srgb, " + color + " 73%, white)",
  ];
}
const previewTones = {
  fronts: surface("fronts"),
  drawers: surface("drawers"),
  cabinets: surface("cabinets"),
};
function addBox(art, row, spec, x, y, z) {
  const w = row.outer,
    d = row.length,
    h = row.height,
    t = spec.stock;
  const walls = drawerWalls(w, d, spec);
  const finish = art.tones?.drawers;
  art.prism(walls.back, z, h, finish ?? carcass, x, y);
  art.prism(walls.left, z, h, finish ?? carcass, x, y);
  art.panel(
    x + t,
    y + t,
    z + row.panelUnderside - row.seat,
    w - 2 * t,
    d - 2 * t,
    spec.bottomStock,
    finish ?? baseWood,
  );
  if (spec.joint === "rabbet") {
    art.prism(walls.right, z, h, finish ?? carcass, x, y);
    art.prism(walls.front, z, h, finish ?? faceWood, x, y);
  } else {
    art.prism(walls.front, z, h, finish ?? faceWood, x, y);
    art.prism(walls.right, z, h, finish ?? carcass, x, y);
  }
}
const dims = (values, format = measure) =>
  values.map((value) => format(value).replaceAll(" ", "\u00a0")).join(" × ");

// Enlarge a single interval on the user's tape. The pointer uses the original
// cut, even when the nearest mark is the next whole inch.
export function tapeReference(sizes, axes, precision) {
  const label = "Tape reference · " + dims(sizes, (n) => tape(n, precision));
  if (!inchSteps.includes(precision)) return element("small", label);
  const details = element("details");
  details.className = "tape-reference";
  details.append(element("summary", label));
  sizes.forEach((n, index) => {
    if (onMark(n, precision)) return;
    const tick = Math.floor(n * precision);
    const start = measure(tick / precision);
    const end = measure((tick + 1) / precision);
    const percent = (n * precision - tick) * 100;
    const row = element("div");
    row.className = "tape-interval";
    row.setAttribute("role", "img");
    row.setAttribute(
      "aria-label",
      `${axes[index]} · about ${Math.round(percent)}% of the way from ${start} to ${end}`,
    );
    const scale = element("span");
    scale.className = "tape-scale";
    scale.style.setProperty("--cut", percent + "%");
    row.append(
      element("b", axes[index]),
      element("span", start),
      scale,
      element("span", end),
    );
    details.append(row);
  });
  return details;
}
function dimension(label, value) {
  const line = element("div");
  line.append(element("dt", label), element("dd", value));
  return line;
}
function cornerDiagram({ stock, lip }) {
  const image = svg("svg", {
    viewBox: "0 0 358 148",
    class: "locking-corner",
    role: "img",
    "aria-label":
      "Locking rabbet, front right corner from above. The side and front interlock. Lip " +
      measure(lip) +
      ". Wall " +
      measure(stock) +
      ".",
  });
  const scale = 64 / stock;
  const seam = lockingSeam(stock, lip).map(([x, y]) => [
    166 - x * scale,
    132 - y * scale,
  ]);
  const shoulder = seam[0][1];
  const board = (outline, fill) =>
    svg("polygon", {
      points: outline.map((p) => p.join(",")).join(" "),
      fill,
      stroke: "#524e3e",
      "stroke-width": 1.3,
      "stroke-linejoin": "round",
    });
  image.append(
    board([[14, 132], [166, 132], ...seam, [14, 68]], faceWood[2]),
    board([[166, 14], ...seam, [102, 14]], carcass[0]),
    svg("path", {
      d: "M14 75 H90 M14 125 H146 M109 14 V56 M159 14 V" + (shoulder - 8),
      stroke: "#766246",
      opacity: 0.45,
      fill: "none",
    }),
    svg("text", { x: 56, y: 105, "text-anchor": "middle" }, "Front"),
    svg("text", { x: 134, y: 48, "text-anchor": "middle" }, "Side"),
    svg("text", { x: 186, y: 30, class: "joint-title" }, "Locking rabbet"),
    svg("text", { x: 186, y: 50 }, "Right corner from above"),
    svg("text", { x: 186, y: 73 }, "Wall " + measure(stock)),
    svg("path", {
      d:
        "M 168 132 H 188" +
        (lip
          ? " M 168 " + shoulder + " H 188 M 184 " + shoulder + " V 132"
          : ""),
      stroke: "#654832",
      fill: "none",
    }),
    svg(
      "text",
      { x: 195, y: (shoulder + 132) / 2 + 4, class: "joint-value" },
      lip ? "Lip " + measure(lip) : "Flush · " + measure(0) + " lip",
    ),
  );
  return image;
}

export function cornerView(plan) {
  const host = $("cornerView");
  host.replaceChildren();
  host.hidden = !plan;
  if (plan) {
    const note = element("p", rabbetCutNote(plan.construction));
    note.className = "note";
    host.append(cornerDiagram(plan.construction), note);
  }
}
// Dimension lines share their endpoints with the projected piece. Extension
// lines carry them just outside the wood so shallow drawers stay readable.
function drawDimension(
  picture,
  axis,
  value,
  start,
  end,
  offset,
  label,
  align = "middle",
  caption = axis,
) {
  const [dx, dy] = offset;
  const [x1, y1] = start,
    [x2, y2] = end;
  const ax = x1 + dx,
    ay = y1 + dy,
    bx = x2 + dx,
    by = y2 + dy;
  const length = Math.hypot(bx - ax, by - ay);
  const tx = (-(by - ay) / length) * 3.4,
    ty = ((bx - ax) / length) * 3.4;
  const group = svg("g", { "data-axis": axis, class: "box-dimension" });
  group.append(
    svg("path", {
      class: "extension",
      d: `M${x1} ${y1}l${dx} ${dy} M${x2} ${y2}l${dx} ${dy}`,
    }),
  );
  group.append(
    svg("path", {
      class: "span",
      d: `M${ax} ${ay}L${bx} ${by} M${ax - tx} ${ay - ty}l${2 * tx} ${2 * ty} M${bx - tx} ${by - ty}l${2 * tx} ${2 * ty}`,
    }),
  );
  const text = svg("text", { x: label[0], y: label[1], "text-anchor": align });
  text.append(
    svg("tspan", { class: "axis-name", x: label[0] }, caption),
    svg("tspan", { class: "axis-value", x: label[0], dy: 18 }, value),
  );
  if (align !== "middle") {
    const available =
      align === "end"
        ? label[0] - 3
        : (picture.id === "spaceDrawing" ? 520 : 360) - label[0] - 3;
    if (value.length * 10.5 > available) {
      text.lastChild.setAttribute("textLength", Math.max(1, available));
      text.lastChild.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
  }
  group.append(text);
  picture.append(group);
}

export function drawSpace() {
  const picture = $("spaceDrawing");
  picture.replaceChildren();
  picture.setAttribute(
    "aria-label",
    "Clear opening · " +
      measure(run) +
      " wide × " +
      measure(height) +
      " high × " +
      measure(spaceDepth) +
      " deep",
  );
  const scale = Math.min(
    326 / (run + 0.52 * spaceDepth),
    193 / (height + 0.42 * spaceDepth),
  );
  const w = run * scale,
    h = height * scale,
    dx = spaceDepth * scale * 0.52,
    dy = spaceDepth * scale * 0.42;
  const x = 252 - (w + dx) / 2,
    y = 121 + (h + dy) / 2,
    right = x + w,
    top = y - h;
  const panel = (points, fill) =>
    picture.append(
      svg("polygon", {
        points: points.map((p) => p.join(",")).join(" "),
        fill,
        stroke: "#56665e",
        "stroke-width": 1.25,
      }),
    );
  panel(
    [
      [x + dx, y - dy],
      [right + dx, y - dy],
      [right + dx, top - dy],
      [x + dx, top - dy],
    ],
    "#e6deca",
  );
  panel(
    [
      [x, y],
      [x + dx, y - dy],
      [x + dx, top - dy],
      [x, top],
    ],
    "#c9bea3",
  );
  panel(
    [
      [x, y],
      [x + dx, y - dy],
      [right + dx, y - dy],
      [right, y],
    ],
    "#d9cfb6",
  );
  if (allowance) {
    const edge = right - allowance * scale;
    panel(
      [
        [edge, y],
        [edge + dx, y - dy],
        [right + dx, y - dy],
        [right, y],
      ],
      "#dfad6b",
    );
  }
  picture.append(
    svg("path", {
      d: `M${x} ${top}H${right}V${y} M${right} ${top}l${dx} ${-dy}`,
      stroke: "#837554",
      "stroke-width": 1.4,
      "stroke-dasharray": "5 4",
      fill: "none",
    }),
  );
  drawDimension(
    picture,
    "Width",
    measure(run),
    [x, y],
    [right, y],
    [0, 19],
    [x + w / 2, y + 39],
  );
  drawDimension(
    picture,
    "Height",
    measure(height),
    [x, y],
    [x, top],
    [-13, 0],
    [x - 22, top + h / 2 - 5],
    "end",
  );
  drawDimension(
    picture,
    "Depth",
    measure(spaceDepth),
    [right, y],
    [right + dx, y - dy],
    [12, 8],
    [right + dx / 2 + 27, y - dy / 2 + 15],
    "start",
  );
}

function boxDiagram(row, spec, slope, scale, precision) {
  const fmt = (n) =>
    units === "mm" ? measure(Math.round(n * 254) / 254) : tape(n, precision);
  const sizes = [row.outer, row.length, row.height];
  const frameWidth = 360,
    baseline = 204,
    width = row.outer * scale;
  const axes = ["Outside width", "Depth", "Height"];
  const endCut = fmt(row.parts[2][2]);
  const outsideCut = spec.joint === "rabbet";
  const widthValue = outsideCut ? endCut : fmt(row.outer);
  const widthLabel = outsideCut ? "Outside width · front & back cut" : axes[0];
  const insideLabel = outsideCut
    ? "Inside width"
    : "Inside width · front & back cut";
  const insideValue = outsideCut ? fmt(row.inner) : endCut;
  const aria =
    row.face.id +
    " · " +
    "Assembled box" +
    ". " +
    [
      widthLabel + " " + widthValue,
      ...axes.slice(1).map((name, i) => name + " " + fmt(sizes[i + 1])),
      insideLabel + " " + insideValue,
    ].join(", ");
  const depthOffset = 0.36 * row.length * scale;
  const x = (frameWidth - width - depthOffset) / 2 + 22;
  const far = x + width,
    top = baseline - row.height * scale;

  const art = drawing(aria, slope);
  addBox(art, row, spec, 0, 0, 0);
  const picture = art.finish();
  const wood = svg("g", {
    transform: `translate(${x} ${baseline}) scale(${scale})`,
  });
  wood.append(...picture.childNodes);
  picture.replaceChildren(wood);
  const backFace = row.length - spec.stock;
  const insideLeft = x + (0.36 * backFace + spec.stock) * scale;
  const insideRight = insideLeft + row.inner * scale;
  const insideTop = top - slope * backFace * scale;
  drawDimension(
    picture,
    "Inside width",
    insideValue,
    [insideLeft, insideTop],
    [insideRight, insideTop],
    [0, -11],
    [(insideLeft + insideRight) / 2, insideTop - 39],
    "middle",
    insideLabel,
  );
  const depthRise = row.length * slope * scale;
  drawDimension(
    picture,
    "Height",
    fmt(sizes[2]),
    [x, baseline],
    [x, top],
    [-11, 0],
    [x - 19, (baseline + top) / 2 - 4],
    "end",
  );
  const middleX = far + depthOffset / 2;
  drawDimension(
    picture,
    "Depth",
    fmt(sizes[1]),
    [far, baseline],
    [far + depthOffset, baseline - depthRise],
    [12, 5],
    [middleX + 20, baseline - depthRise / 2],
    "start",
  );
  drawDimension(
    picture,
    axes[0],
    widthValue,
    [x, baseline],
    [far, baseline],
    [0, 13],
    [(x + far) / 2, baseline + 29],
    "middle",
    widthLabel,
  );
  picture.setAttribute("viewBox", `0 0 ${frameWidth} ${baseline + 56}`);
  return picture;
}

export function allBoxes(plan, precision, cabinet, previewOnly = false) {
  const grid = $("boxSheet");
  const expanded =
    grid.dataset.cabinet === String(cabinet)
      ? new Set(
          [...grid.querySelectorAll("details[open]")].map(
            (d) => d.dataset.drawer,
          ),
        )
      : new Set();
  grid.dataset.cabinet = String(cabinet);
  grid.replaceChildren();
  $("grooveGuide").replaceChildren();
  if (!plan) return;
  grid.className = previewOnly ? "box-grid provisional" : "box-grid";
  const fmt = (n) =>
    units === "mm" ? measure(Math.round(n * 254) / 254) : tape(n, precision);
  if (!previewOnly) $("grooveGuide").append(grooveGuide(plan, cabinet));
  const rows = [...plan.schedule].reverse(),
    slope = 0.52;
  const scale = Math.min(
    192 / Math.max(...rows.map((r) => r.outer + 0.36 * r.length)),
    143 / Math.max(...rows.map((r) => r.height + slope * r.length)),
  );
  for (const row of rows) {
    const card = element("article");
    card.className = "drawer-card";
    card.append(element("h3", row.face.id));
    const fig = element("figure");
    if (previewOnly) {
      const art = drawing(row.face.id + " · Fit preview", slope);
      addBox(art, row, plan.construction, 0, 0, 0);
      fig.append(art.finish());
      card.append(fig);
      grid.append(card);
      continue;
    }
    fig.append(boxDiagram(row, plan.construction, slope, scale, precision));
    const clearance = element("dl");
    clearance.className = "box-clearance";
    clearance.append(dimension("Clear above box", fmt(row.above)));
    const details = element("details");
    details.dataset.drawer = row.face.id;
    details.open = expanded.has(row.face.id);
    details.append(element("summary", "Usable inside dimensions"));
    const data = element("dl");
    data.className = "inside-sizes";
    data.append(
      dimension("Width", fmt(row.inner)),
      dimension("Depth", fmt(row.length - 2 * plan.construction.stock)),
      dimension("Height", fmt(row.insideHeight)),
    );
    details.append(data);
    const sizes = element("dl");
    sizes.className = "part-sizes";
    for (const [name, axis, pair] of [
      ["Front & back × 2", "Width × height", [row.parts[2][2], row.height]],
      ["Sides × 2", "Length × height", [row.parts[0][2], row.height]],
      [
        "Bottom panel",
        "Width × depth · " +
          measure(plan.construction.bottomStock) +
          (plan.construction.sheets.bottomStock.estimate
            ? " nominal"
            : " stock"),
        row.parts[4].slice(1, 3),
      ],
    ]) {
      const item = dimension(name, dims(pair, fmt));
      item.firstChild.append(element("small", axis));
      sizes.append(item);
    }
    card.append(fig, sizes, clearance, details);
    grid.append(card);
  }
}

function fineSize(n) {
  const fine = measure(n);
  if (units !== "in" || onMark(n, 64)) return fine;
  return tape(n, 64) + " (" + formatLength(n, "mm") + ")";
}
function grooveText(plan) {
  const { groove, bottomStock, bottomFit, sheets } = plan.construction;
  return (
    (sheets.bottomStock.estimate ? "Estimated groove " : "Cut a groove ") +
    measure(groove) +
    " deep × " +
    measure(bottomStock) +
    " wide in both sides, front and back. Set the lower edge " +
    fineSize(plan.hardware.recess) +
    " above the wall bottom. Panel sizes include " +
    measure(bottomFit) +
    " total fitting allowance per axis." +
    (sheets.bottomStock.estimate
      ? " Measure the bottom panel to confirm the groove width."
      : "")
  );
}
function grooveGuide(plan, cabinet) {
  const guide = element("div");
  guide.className = "groove-guide";
  const { stock: t, groove: g, bottomStock: b } = plan.construction;
  const recess = plan.hardware.recess;
  const scale = Math.min(94 / t, 92 / (recess + b)),
    left = 24,
    right = left + t * scale,
    stop = right - g * scale,
    bottom = 142 - recess * scale,
    top = bottom - b * scale;
  const cross = svg("svg", {
    viewBox: "0 0 288 160",
    role: "img",
    "aria-label": "Bottom groove cross section",
  });
  cross.append(
    svg("path", {
      d:
        "M" +
        left +
        " 10 H" +
        right +
        " V" +
        top +
        " H" +
        stop +
        " V" +
        bottom +
        " H" +
        right +
        " V142 H" +
        left +
        " Z",
      fill: carcass[0],
      stroke: "#534f43",
    }),
    svg("rect", {
      x: stop + (plan.construction.bottomFit * scale) / 2,
      y: top,
      width: 268 - stop - (plan.construction.bottomFit * scale) / 2,
      height: b * scale,
      fill: faceWood[0],
      stroke: "#534f43",
    }),
    svg("path", {
      d:
        "M" +
        stop +
        " " +
        (top - 3) +
        "v-16 m0 5 H" +
        right +
        " v-5 m0 16 v-11 H137",
      fill: "none",
      stroke: "#253f41",
    }),
    svg(
      "text",
      {
        x: 143,
        y: top - 9,
        fill: "#213533",
        "font-size": 14,
        "font-weight": 700,
      },
      measure(g) + " deep",
    ),
    svg("path", {
      d: "M136 " + top + "h-12 m6 0 V" + bottom + " m-6 0 h12",
      fill: "none",
      stroke: "#253f41",
    }),
    svg(
      "text",
      {
        x: 143,
        y: (top + bottom) / 2 + 5,
        fill: "#213533",
        "font-size": 14,
        "font-weight": 700,
      },
      measure(b) + " wide",
    ),
    svg(
      "text",
      { x: 143, y: bottom + 20, fill: "#213533", "font-size": 13 },
      "Bottom panel",
    ),
  );
  const caption = element("div");
  caption.append(
    element("h3", "Bottom groove · Cabinet " + (cabinet + 1)),
    element("p", grooveText(plan)),
  );
  guide.append(cross, caption);
  return guide;
}

export function frameDescription(f, part) {
  const top =
    f.top === "panel"
      ? "Full top"
      : "Two " + measure(f.topWidth) + " top stringers";
  const back =
    f.back === "none"
      ? "No back"
      : f.back === "rails"
        ? "Two " + measure(f.backWidth) + " back stringers"
        : measure(f.thickness) +
          (f.back === "applied"
            ? " applied back"
            : " recessed back · " + measure(f.setback) + " setback") +
          " · " +
          measure(f.backHeight) +
          " high";
  if (part === "back") return back;
  if (part === "top") return top;
  return back + " · " + top;
}
function drawFrame(art, x, f) {
  const boards = framePanels(f);
  const paint = (piece, wood = carcass) => {
    const [left, ...rest] = piece.bounds;
    art.panel(x + left, ...rest, art.tones?.cabinets ?? wood);
  };
  for (const back of boards.back)
    paint(back, f.back === "rails" ? faceWood : carcass);
  paint(boards.sides[0]);
  paint(boards.floor, baseWood);
  if (boards.tops[1]) paint(boards.tops[1]);
  return () => {
    paint(boards.sides[1]);
    paint(boards.tops[0]);
  };
}
function frameIllustration(frame, i) {
  const art = drawing("Cabinet " + (i + 1) + " · " + frameDescription(frame));
  drawFrame(art, 0, frame)();
  return art.finish();
}
export function frameView(frame, i) {
  $("frameArt").replaceChildren(frameIllustration(frame, i));
  $("frameDetails").replaceChildren(
    element("strong", "Cabinet " + (i + 1)),
    element("p", frameDescription(frame)),
    element(
      "p",
      measure(frame.sideDepth) +
        " side depth · " +
        measure(frame.clearDepth) +
        " clear",
    ),
  );
}
export function assembly(
  cases,
  cabinets,
  layouts,
  builds,
  opened,
  framesOnly = false,
  preview = true,
) {
  const art = drawing(
    opened
      ? "Assembled cabinets with drawers pulled forward"
      : framesOnly
        ? "Cabinet frames"
        : "Assembled cabinets with fronts closed",
  );
  if (preview) art.tones = previewTones;
  let x = 0;
  for (const [i, cab] of cabinets.entries()) {
    const w = cases.widths[i],
      front = layouts[i],
      plan = builds[i]?.plan ?? (preview ? builds[i]?.proposal : undefined);
    const finishFrame = drawFrame(art, x, cases.frames[i]);
    const fronts = [];
    if (!framesOnly && front.heights) {
      const placed = frontPositions(front);
      for (const { z, h, r } of placed.reverse()) {
        const row = plan?.schedule.find((item) => item.face.row === r);
        const pull =
          opened && row
            ? row.length * (0.36 + (0.47 * (r + 1)) / placed.length)
            : 0;
        if (row && (pull || !hasFace(cab)))
          addBox(
            art,
            row,
            plan.construction,
            x + (w - row.outer) / 2,
            -pull,
            plan.opening.floor + row.seat,
          );
        if (hasFace(cab))
          fronts.push(() =>
            art.panel(
              x + front.leftInset,
              -frontStock - pull,
              z,
              front.width,
              frontStock,
              h,
              art.tones?.fronts ?? faceWood,
            ),
          );
      }
    }
    finishFrame();
    fronts.forEach((paint) => paint());
    x += w;
  }
  return art.finish();
}

// Show wood-to-wood gaps at scale. The runner occupies part of each gap.
function gapView(plan) {
  const rows = [...plan.schedule].reverse(),
    h = plan.opening.height;
  const gaps = boxGaps(plan);
  const total = Math.max(174, rows.length * 54 + 32),
    scale = (total - 32) / h;
  const fig = element("figure");
  fig.className = "gap-view";
  const diagram = svg("svg", {
    viewBox: "0 0 328 " + total,
    role: "img",
    "aria-label": "Drawer gaps from the side, top to bottom",
  });
  function line(y, iy, label, value) {
    diagram.append(
      svg("path", {
        d: "M88 " + y + " H98 L109 " + iy + " H115",
        stroke: "#586966",
        fill: "none",
      }),
      svg("circle", { cx: 88, cy: y, r: 2, fill: "#74542f" }),
      svg(
        "text",
        { x: 120, y: iy + 4, "font-size": 13, fill: "#344c48" },
        label,
      ),
      svg(
        "text",
        {
          x: 321,
          y: iy + 4,
          "font-size": 14,
          "text-anchor": "end",
          "font-weight": 700,
          fill: "#243837",
        },
        tape(value, plan.tapeIncrement),
      ),
    );
  }
  diagram.append(
    svg("rect", {
      x: 8,
      y: 16,
      width: 88,
      height: h * scale,
      fill: "#dee8e5",
      stroke: "#526763",
    }),
  );
  rows.forEach((row, i) => {
    const { upper, lower } = gaps[i],
      y = 16 + (h - lower) * scale;
    diagram.append(
      svg("rect", {
        x: 8,
        y,
        width: 88,
        height: row.height * scale,
        fill: faceWood[0],
        stroke: "#695540",
      }),
    );
    line(
      y - ((upper - lower) * scale) / 2,
      16 + i * 54,
      i ? "Gap " + i + " – " + (i + 1) : "Above box 1",
      upper - lower,
    );
    line(
      y + (row.height * scale) / 2,
      43 + i * 54,
      "Box " + (i + 1) + " height",
      row.height,
    );
  });
  const bottom = gaps.at(-1).upper;
  line(16 + (h - bottom / 2) * scale, total - 16, "Below last box", bottom);
  fig.append(
    diagram,
    element(
      "figcaption",
      "Side view · gaps between wooden boxes include the space for slides.",
    ),
  );
  return fig;
}

export function projectReview(
  cases,
  cabinets,
  layouts,
  builds,
  opened,
  edit,
  selected,
) {
  const view = $("renderView"),
    entries = $("reviewCabinets");
  view.replaceChildren();
  const gaps = $("reviewGaps");
  gaps.hidden = true;
  gaps.replaceChildren();
  entries.replaceChildren();
  if (!cases) {
    showReview(null);
    view.textContent = $("spaceError").textContent;
    return;
  }
  for (const [i, cab] of cabinets.entries()) {
    const w = cases.widths[i],
      front = layouts[i],
      plan = builds[i]?.plan;
    const entry = element("div"),
      tag = element("h3", "Cabinet " + (i + 1));
    const choice =
      cab.type === "Drawers"
        ? cab.count + " drawer" + (cab.count === 1 ? "" : "s")
        : cab.type === "Door"
          ? "Door"
          : "Open bay";
    entry.append(
      tag,
      element(
        "p",
        choice + " · " + caseSize(w, cases.precision) + " outside width",
      ),
    );
    if (plan)
      entry.append(
        element(
          "p",
          measure(plan.length) +
            " TANDEM " +
            plan.construction.slide +
            " · " +
            tape(plan.opening.depth - plan.length, plan.tapeIncrement) +
            " behind boxes",
        ),
      );
    entry.append(element("p", frameDescription(cases.frames[i])));
    if (plan) {
      if (opened) {
        gaps.hidden = false;
        const label = element("button", "Cabinet " + (i + 1));
        label.dataset.cab = i;
        label.type = "button";
        label.setAttribute("aria-label", "Side view of Cabinet " + (i + 1));
        label.onclick = () => {
          for (const other of gaps.querySelectorAll("button"))
            other.setAttribute("aria-pressed", String(other === label));
          gaps.querySelector("figure")?.remove();
          gaps.append(gapView(plan));
        };
        if (!gaps.firstChild) {
          const choices = element("div");
          choices.className = "gap-choices";
          gaps.append(choices);
        }
        gaps.firstChild.append(label);
        if (i === selected || !gaps.querySelector("figure")) label.click();
        else label.setAttribute("aria-pressed", "false");
      }
      entry.append(
        element(
          "p",
          "Clear above each box, top down · " +
            [...plan.schedule]
              .reverse()
              .map((r) => tape(r.above, plan.tapeIncrement))
              .join(" / "),
        ),
      );
      if (plan.count > 1 && hasFace(cab))
        entry.append(
          element("p", "Between decorative faces · " + measure(gap)),
        );
    }
    if (front.extra > 1e-8)
      entry.append(
        element(
          "p",
          "Top gap · " + caseSize(front.extra + gap, cases.precision, true),
        ),
      );
    const issue = front.error || builds[i]?.error;
    if (issue) {
      const note = element("p", issue);
      note.className = "err";
      entry.append(note);
    }
    const link = element("button", issue ? "Adjust cabinet" : "Edit design");
    link.className = "box-link";
    link.onclick = () => edit(i, issue && !front.error ? "boxes" : "fronts");
    entry.append(link);
    entries.append(entry);
  }
  view.style.minWidth = "";
  const drawing = assembly(cases, cabinets, layouts, builds, opened);
  view.append(drawing);
  const labels = element("div");
  labels.className = "render-labels";
  if (cabinets.length > 3)
    drawing.style.minWidth = labels.style.minWidth =
      cabinets.length * 118 + "px";
  labels.style.gridTemplateColumns = cases.widths
    .map((w) => w + "fr")
    .join(" ");
  cabinets.forEach((_, i) =>
    labels.append(
      element(
        "span",
        "Cabinet " +
          (i + 1) +
          " · " +
          caseSize(cases.widths[i], cases.precision),
      ),
    ),
  );
  view.append(labels);
  showReview(cases, cabinets, layouts, builds, opened, edit);
}

export function miniFront(cab, heights) {
  const icon = element("span");
  icon.className = "mini-front " + cab.type.toLowerCase();
  icon.setAttribute("aria-hidden", "true");
  for (const h of heights ?? [1]) {
    const row = element("span");
    row.style.flex = String(h);
    icon.append(row);
  }
  return icon;
}

function cabinetCuts(parts, references) {
  const ledger = element("table");
  ledger.className = "ledger-parts";
  const head = ledger.createTHead().insertRow();
  for (const label of ["ID", "Part", "Along × across", "Stock", "Qty"]) {
    const th = element("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = ledger.createTBody();
  for (const p of parts) {
    const row = body.insertRow();
    row.style.setProperty("--part-color", p.color);
    const sheet = references?.get(p.code)?.values().next().value;
    const code = element(sheet ? "button" : "span", p.code);
    if (sheet) {
      code.title = "Find " + p.code + " on sheet " + sheet;
      code.setAttribute("aria-label", code.title);
      code.onclick = () => showOnSheet(sheet, p.code, code);
    }
    row.insertCell().append(code);
    const name = p.name
      .replace("Cabinet ", "")
      .replace("Drawer ", "D")
      .replace(" · box ", " ")
      .replace(" · decorative front", " face")
      .replace("front & back", "front/back");
    const part = element("th", name[0].toUpperCase() + name.slice(1));
    part.scope = "row";
    row.append(part);
    const size = row.insertCell();
    size.title = p.axes.join(" × ");
    const values = [p.along, p.across];
    const exact = dims(values);
    if (units === "in" && values.some((v) => !onMark(v, 64))) {
      const detail = element("details");
      const rounded = element(
        "summary",
        dims(values, (v) => tape(v, 64)),
      );
      rounded.title = "Calculated cut · " + exact;
      detail.append(rounded, element("small", exact));
      size.append(detail);
    } else size.textContent = exact;
    row.insertCell().textContent = measure(p.t);
    row.insertCell().textContent = p.qty * repeats;
  }
  return ledger;
}

// Batch only matching cuts of the same kind, stock and grain orientation.
function groupedCuts(parts, precision) {
  const totals = new Map();
  for (const p of parts) {
    const key = JSON.stringify([p.kind, materialKey(p), p.along, p.across]);
    if (!totals.has(key)) totals.set(key, { ...p, qty: 0, codes: [] });
    const row = totals.get(key);
    row.qty += p.qty * repeats;
    row.codes.push(p.code);
  }
  const table = element("table");
  table.className = "ticket-table batch-table";
  table.createCaption().textContent = "Matching cuts across all sets";
  const labels = [
    "Part",
    "Along grain",
    "Across grain",
    "Stock",
    "Qty",
    units === "mm" ? "m²" : "ft²",
  ];
  const head = table.createTHead().insertRow();
  for (const label of labels) {
    const th = element("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = table.createTBody();
  for (const p of [...totals.values()].sort(
    (a, b) => b.t - a.t || b.along * b.across - a.along * a.across,
  )) {
    const row = body.insertRow();
    const title = element("th", p.kind);
    title.scope = "row";
    title.style.setProperty("--part-color", p.color);
    title.append(element("small", p.codes.join(" · ")));
    row.append(title);
    const area =
      p.along * p.across * p.qty * (units === "mm" ? 0.0254 ** 2 : 1 / 144);
    for (const value of [
      measure(p.along),
      measure(p.across),
      measure(p.t),
      p.qty,
      area.toFixed(2),
    ]) {
      const cell = row.insertCell();
      cell.dataset.heading = labels[cell.cellIndex];
      cell.textContent = value;
      const size = [p.along, p.across][cell.cellIndex - 1];
      if (size && units === "in" && precision && !onMark(size, 64))
        cell.append(element("small", tape(size, precision) + " on tape"));
    }
  }
  return table;
}

export function expandChecklist() {
  for (const group of $("cutChecklist").children) group.populate?.();
}
function printGuide(cases, cabinets, layouts, builds, include, tapeStep) {
  const host = $("printGuide");
  if (include.cabinets)
    host.append(
      assembly(
        cases,
        cabinets,
        layouts,
        builds,
        include.boxes,
        !include.boxes,
        false,
      ),
    );
  if (!include.boxes) return;
  builds.forEach(({ plan, positions }, i) => {
    if (!plan) return;
    const section = element("article");
    const schedule = element("div");
    schedule.append(
      element("h3", "Cabinet " + (i + 1) + " · drawer setup"),
      element(
        "p",
        caseSize(plan.opening.width, cases.precision, true) +
          " clear width · " +
          measure(plan.opening.depth) +
          " clear depth · " +
          fineSize(plan.construction.bracketHeight) +
          " slide profile",
      ),
      element(
        "p",
        plan.construction.joint === "rabbet"
          ? "Locking rabbet · " +
              measure(plan.construction.lip) +
              " lip at each end"
          : "Pocket screws · ends fit between the sides",
      ),
      element("p", grooveText(plan)),
    );
    if (plan.construction.joint === "rabbet")
      schedule.append(
        cornerDiagram(plan.construction),
        element("p", rabbetCutNote(plan.construction)),
      );
    const slides = element("table");
    slides.className = "slide-schedule";
    slides.createCaption().textContent =
      "Measure slide bottoms from the inside floor on both sides.";
    const head = slides.createTHead().insertRow();
    for (const label of [
      "Drawer",
      "Slide bottom",
      "Spacer below",
      "Clear above box",
    ]) {
      const th = element("th", label);
      th.scope = "col";
      head.append(th);
    }
    const body = slides.createTBody();
    positions.forEach((pos, k) => {
      const row = body.insertRow();
      const label = element("th", pos.face.id);
      label.scope = "row";
      row.append(label);
      for (const length of [pos.bottom, pos.spacer]) {
        const cell = row.insertCell();
        cell.textContent = measure(length);
        if (length != null && units === "in" && !onMark(length, tapeStep))
          cell.append(element("small", tape(length, tapeStep) + " on tape"));
      }
      if (pos.spacer == null) row.cells[1].append(" on floor");
      row.insertCell().textContent = tape(
        plan.schedule[k].above,
        plan.tapeIncrement,
      );
    });
    schedule.append(slides);
    section.append(gapView(plan), schedule);
    host.append(section);
  });
}
export function shopError(
  cab,
  layout,
  build,
  include = shopParts($("cutScope").value),
) {
  if (include.boxes && cab.type === "Drawers")
    return layout.error || build.error;
  if (include[cab.type] && hasFace(cab)) return layout.error;
}

export function projectTicket(cases, cabinets, layouts, builds, precision) {
  const summary = $("projectSummary"),
    list = $("cutChecklist"),
    status = $("cutProgress");
  const include = shopParts($("cutScope").value);
  const scope = $("cutScope").selectedOptions[0];
  const scopeLabel = scope.value === "all" ? "" : scope.textContent;
  $("jumpSlides").hidden = $("slideSetup").hidden =
    !include.boxes || !cabinets.some((c) => c.type === "Drawers");
  const expanded = new Set(
    [...list.querySelectorAll(".cut-group[open]")].map(
      (node) => node.dataset.cab,
    ),
  );
  for (const id of ["sheetPlans", "printGuide", "cabinetLedger", "groupedCuts"])
    $(id).replaceChildren();
  $("listViews").hidden =
    $("jumpSheets").parentElement.hidden =
    $("checklistHeading").closest(".checklist-intro").hidden =
      true;
  summary.replaceChildren();
  list.replaceChildren();
  status.textContent = "";
  $("shopTotals").textContent = "";
  $("checkWarning").textContent = "";
  $("printCuts").disabled = $("printChecklist").disabled = true;
  $("toggleGroups").hidden = true;
  if (!cases) {
    $("stockSummary").replaceChildren();
    summary.textContent = $("spaceError").textContent;
    return;
  }
  const errors = cabinets.map((cab, i) =>
    shopError(cab, layouts[i], builds[i], include),
  );
  const partial = errors.some(Boolean);
  // Assign the project IDs before filtering so marks and printed IDs stay with the same pieces.
  const allGroups = cabinets.map((cab, i) =>
    pieceGroups(cases, layouts, builds, cab, i),
  );
  const groups = allGroups.map((parts) =>
    parts.filter((p) => include[p.category]),
  );
  const parts = groups.flat();
  if (!parts.length) $("stockSummary").replaceChildren();
  const name = $("projectName").value.trim();
  if (name || scopeLabel) {
    const title = element("h3", [name, scopeLabel].filter(Boolean).join(" · "));
    if (!name) title.className = "project-spec";
    summary.append(title);
  }
  if (!parts.length && !partial) {
    const reason =
      scope.value === "boxes"
        ? "No drawer boxes in this design."
        : scope.value === "drawers"
          ? "No separate drawer faces. Exposed fronts are part of the drawer boxes."
          : "No doors or separate drawer faces in this design.";
    $("shopTotals").textContent = reason;
    summary.append(element("p", reason));
    return;
  }
  // Exact sizing still needs a usable tick beside hardware-derived fractions.
  const tapeStep = tapePrecision(precision || 64);
  printGuide(cases, cabinets, layouts, builds, include, tapeStep);
  const boxes =
    builds.reduce((n, build) => n + (build.plan?.count ?? 0), 0) * repeats;
  const drawerFronts =
    parts.filter((p) => p.category === "Drawers").length * repeats;
  const doors = parts.filter((p) => p.category === "Door").length * repeats;
  const printInfo = element("div");
  printInfo.className = "project-spec";
  summary.append(printInfo);
  if (include.cabinets)
    printInfo.append(
      element(
        "p",
        caseSize(cases.built, precision) +
          " wide × " +
          measure(height) +
          " high × " +
          measure(depth) +
          " cabinet depth" +
          (include.Drawers && closedDepth !== depth
            ? " · " + measure(closedDepth) + " with fronts closed"
            : "") +
          " · " +
          caseSize(cases.clearance, precision, true) +
          " free at right",
      ),
    );
  const hasFronts = drawerFronts + doors > 0;
  const setup = [
    include.cabinets && "Cabinet stock " + measure(stock),
    hasFronts && "Front stock " + measure(frontStock),
    "Kerf " + measure(cases.kerf),
    "Edge trim " + measure(cases.edgeTrim),
  ];
  const quantities = [
    repeats + (repeats === 1 ? " set" : " identical sets"),
    include.cabinets &&
      cabinets.length * repeats +
        (cabinets.length * repeats === 1 ? " cabinet" : " cabinets"),
    !!doors && doors + " door" + (doors === 1 ? "" : "s"),
    !!drawerFronts &&
      drawerFronts + " drawer front" + (drawerFronts === 1 ? "" : "s"),
    include.boxes &&
      !!boxes &&
      boxes + " drawer box" + (boxes === 1 ? "" : "es"),
    include.boxes &&
      !!boxes &&
      boxes + (boxes === 1 ? " pair of slides" : " pairs of slides"),
  ];
  printInfo.append(element("p", setup.filter(Boolean).join(" · ")));
  summary.append(element("p", quantities.filter(Boolean).join(" · ")));
  if (hasFronts)
    summary.append(
      element(
        "p",
        measure(gap) +
          " gap between fronts · " +
          (band
            ? "Cuts exclude banding of " + measure(band) + " on each edge"
            : "Faces cut to finished size"),
      ),
    );
  if (partial) {
    const warning = element(
      "p",
      "Partial checklist · only the resolved parts are included.",
    );
    warning.className = "err";
    summary.prepend(warning);
    cabinets.forEach((cab, i) => {
      const cause = errors[i];
      if (cause) {
        const warning = element(
          "p",
          "Cabinet " +
            (i + 1) +
            " · " +
            (layouts[i].error && hasFace(cab) && include[cab.type]
              ? include.boxes && cab.type === "Drawers"
                ? "front and drawer box parts omitted"
                : "front parts omitted"
              : "drawer box parts omitted") +
            ". " +
            cause,
        );
        warning.className = "err";
        summary.append(warning);
      }
    });
  }
  if (!parts.length) {
    $("shopTotals").textContent =
      "No cuts available. Check the measurements below.";
    return;
  }
  $("listViews").hidden =
    $("jumpSheets").parentElement.hidden =
    $("checklistHeading").closest(".checklist-intro").hidden =
      false;
  const { references, sheets } =
    sheetPlans(groups, cases, partial, tapeStep, scopeLabel) ?? {};
  if (!references) {
    const unmeasured = [
      ...new Set(
        parts.filter((p) => p.estimate).map((p) => p.use.toLowerCase()),
      ),
    ];
    if (unmeasured.length) {
      const note = element(
        "p",
        "Verify actual thickness before cutting " + unmeasured.join(", ") + ".",
      );
      note.className = "stock-warning";
      summary.append(note);
    }
  }
  const ledger = $("cabinetLedger");
  $("groupedCuts").append(groupedCuts(parts, tapeStep));
  const hint = element(
    "p",
    "Along grain × across grain" +
      (repeats > 1 ? " · Totals for " + repeats + " sets" : "") +
      (references ? " · IDs link to sheets" : ""),
  );
  hint.className = "ledger-key";
  const cards = element("div");
  cards.className = "ledger-grid";
  ledger.append(hint, cards);
  cabinets.forEach((cab, i) => {
    if (!groups[i].length) return;
    const card = element("article");
    const frame = cases.frames[i];
    const dimensions = element("div");
    dimensions.className = "cabinet-reference";
    const front = layouts[i];
    const hasFront = include[cab.type] && hasFace(cab) && front.heights;
    const fmt = (value) =>
      caseSize(value, precision, true).replaceAll(" ", "\u00a0");
    const detail = element("div");
    detail.append(element("h3", "Cabinet " + (i + 1)));
    if (include.cabinets) {
      dimensions.append(frameIllustration(frame, i));
      detail.append(
        element(
          "strong",
          caseSize(cases.widths[i], precision) +
            " wide · " +
            measure(frame.sideDepth) +
            " sides",
        ),
        element("p", frameDescription(frame)),
      );
    } else if (hasFront) {
      dimensions.append(miniFront(cab, front.heights));
      detail.append(element("strong", "Finished width " + fmt(front.width)));
      const sizes = front.heights.map(fmt);
      const heights = sizes.every((size) => size === sizes[0])
        ? (sizes.length > 1 ? sizes.length + " faces · " : "") +
          sizes[0] +
          " high"
        : "Heights · " +
          sizes.map((size, r) => "D" + (r + 1) + "\u00a0" + size).join(" · ");
      detail.append(element("p", heights));
    }
    dimensions.append(detail);
    card.append(dimensions, cabinetCuts(groups[i], references));
    cards.append(card);
    if (hasFront) {
      const label = include.cabinets
        ? "Finished " +
          (cab.type === "Door" ? "door" : "faces") +
          " · " +
          fmt(front.width) +
          " wide × " +
          front.heights.map(fmt).join(" / ") +
          " high · "
        : "";
      card.append(
        element(
          "p",
          label +
            "From cabinet edges · left " +
            fmt(front.leftInset) +
            " · right " +
            fmt(front.rightInset) +
            " · top " +
            fmt(gap + front.extra) +
            " · bottom " +
            fmt(gap),
        ),
      );
    }
    const spec = include.boxes && builds[i].plan?.construction;
    if (spec) {
      const plan = builds[i].plan;
      const delta = plan.opening.width - plan.opening.calculated.width;
      const detail = element(
        "p",
        (Math.abs(delta) > 1e-8 ? "Cabinet " + (i + 1) + " · " : "") +
          measure(plan.length) +
          " TANDEM " +
          spec.slide +
          " · " +
          plan.count * repeats +
          (plan.count * repeats === 1 ? " pair" : " pairs") +
          (Math.abs(delta) > 1e-8
            ? " · Measured opening " +
              measure(plan.opening.width) +
              " differs from the planned " +
              caseSize(plan.opening.calculated.width, cases.precision, true) +
              ". Verify before cutting."
            : ""),
      );
      if (Math.abs(delta) > 1e-8) detail.className = "err";
      if (detail.className === "err") summary.append(detail);
      else card.append(detail);
      card.append(
        element(
          "p",
          "Walls " +
            measure(spec.stock) +
            " · Bottom " +
            measure(spec.bottomStock) +
            " · Groove depth " +
            measure(spec.groove),
        ),
      );
    }
    if (spec?.joint === "rabbet")
      card.append(
        element("p", "Locking rabbet · " + measure(spec.lip) + " lip per end"),
      );
  });
  if (cards.querySelector("details"))
    hint.append(" · ≈ nearest 1/64″, open for calculated size");
  let total = 0,
    done = 0,
    hiddenDone = 0;
  const progress = () => {
    status.textContent =
      done + " of " + total + (total === 1 ? " piece cut" : " pieces cut");
    const excluded = checked.size - done - hiddenDone;
    $("checkWarning").textContent =
      excluded > 0
        ? excluded +
          " saved " +
          (excluded === 1 ? "check" : "checks") +
          " for pieces that are omitted or no longer match this layout. Marks stay with the original sizes."
        : "";
  };
  // Saved checks use the original part names and dimension order.
  const pieceKey = (i, p, copy, piece) =>
    JSON.stringify([
      i,
      p.name === "Top stringers" ? "Top rails" : p.name,
      p.width,
      p.length,
      p.t,
      copy,
      piece,
    ]);
  $("shopTotals").textContent =
    $("stockSummary").querySelector("strong")?.textContent ??
    (partial
      ? "Partial checklist · check cabinet fit before cutting."
      : "Check sheet sizes before cutting.");
  for (const [i, group] of allGroups.entries()) {
    for (const part of group) {
      const included = include[part.category];
      if (included) total += part.qty * repeats;
      if (!checked.size) continue;
      for (let copy = 1; copy <= repeats; copy++)
        for (let n = 1; n <= part.qty; n++)
          if (checked.has(pieceKey(i, part, copy, n))) {
            if (included) done++;
            else hiddenDone++;
          }
    }
  }
  const lazy = total > 500;
  for (const [i, parts] of groups.entries()) {
    if (!parts.length) continue;
    const group = element("details");
    group.dataset.cab = String(i);
    group.open = expanded.has(String(i));
    group.className = "cut-group";
    const quantity = parts.reduce((n, p) => n + p.qty, 0) * repeats;
    group.append(
      element(
        "summary",
        "Cabinet " +
          (i + 1) +
          " · " +
          quantity +
          (quantity === 1 ? " piece" : " pieces"),
      ),
    );
    group.populate = () => {
      if (group.querySelector("table")) return;
      const table = element("table");
      table.className = "ticket-table checklist-table";
      const head = table.createTHead().insertRow();
      for (const label of [
        "Part",
        "Along × across grain",
        "Stock",
        repeats > 1 ? "Cut by set" : "Cut",
      ]) {
        const th = element("th", label);
        th.scope = "col";
        head.append(th);
      }
      const body = table.createTBody();
      for (const p of parts) {
        const tr = body.insertRow(),
          th = element("th", p.name);
        th.scope = "row";
        tr.id = "cut-" + p.code;
        tr.tabIndex = -1;
        const id = element("span", p.code + " ");
        id.className = "part-code";
        th.prepend(id);
        const grain = element(
          "small",
          p.axes[0] + " × " + p.axes[1].toLowerCase(),
        );
        grain.className = "grain-note";
        th.append(grain);
        const sheets = references?.get(p.code);
        if (sheets) {
          const ref = element(
            "small",
            sheets.size === 1 ? "Sheet " : "Sheets ",
          );
          ref.className = "sheet-ref";
          for (const n of sheets) {
            if (ref.childElementCount) ref.append(", ");
            const link = element("button", n);
            link.className = "sheet-link";
            link.setAttribute(
              "aria-label",
              "Find " + p.code + " on sheet " + n,
            );
            link.onclick = () => showOnSheet(n, p.code, link);
            ref.append(link);
          }
          th.append(ref);
        }
        tr.append(th);
        const cut = tr.insertCell();
        const sizes = [p.along, p.across];
        const calculated = element("strong", dims(sizes));
        cut.append(calculated);
        if (units === "in" && sizes.some((n) => !onMark(n, tapeStep))) {
          cut.append(tapeReference(sizes, p.axes, tapeStep));
        }
        const material = tr.insertCell();
        material.textContent = measure(p.t);
        const cell = tr.insertCell();
        for (let copy = 1; copy <= repeats; copy++) {
          const line = element("span", repeats > 1 ? "Set " + copy + " " : "");
          line.className = "run-checks";
          for (let piece = 1; piece <= p.qty; piece++) {
            const key = pieceKey(i, p, copy, piece),
              box = element("input");
            box.type = "checkbox";
            box.checked = checked.has(key);

            box.setAttribute(
              "aria-label",
              "Set " +
                copy +
                ", Cabinet " +
                (i + 1) +
                ", " +
                p.name +
                ", piece " +
                piece,
            );
            box.onchange = () => {
              if (box.checked) {
                checked.add(key);
                done++;
              } else {
                checked.delete(key);
                done--;
              }
              progress();
            };
            line.append(box);
          }
          cell.append(line);
        }
      }
      group.append(table);
    };
    if (!lazy || group.open) group.populate();
    group.ontoggle = () => {
      if (group.open) group.populate();
    };
    list.append(group);
  }
  if (
    units === "in" &&
    parts.some((p) => !onMark(p.along, tapeStep) || !onMark(p.across, tapeStep))
  )
    printInfo.append(
      element(
        "p",
        "≈ rounded. Tape references show the nearest " +
          markName(tapeStep) +
          ". Use calculated sizes for fit.",
      ),
    );
  progress();
  $("printCuts").disabled = $("printChecklist").disabled = false;
  $("toggleGroups").hidden = false;
  $("toggleGroups").textContent = list.querySelector(".cut-group:not([open])")
    ? "Expand all cabinets"
    : "Collapse all cabinets";
  return { parts, sheets, allParts: allGroups.flat() };
}
