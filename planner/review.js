import {
  band,
  caseSize,
  closedDepth,
  depth,
  gap,
  height,
  measure,
  repeats,
  stock,
  tape,
} from "./layout.js";
import {
  corners,
  modelCamera,
  placePart,
  reviewParts,
} from "./review-model.js";
import { renderer } from "./review-render.js";
import { showFinishes } from "./finishes.js";
import { boxGaps, shopParts } from "./parts.js";
import { formatLength } from "../src/shop-measure.js";

const $ = (id) => document.getElementById(id);
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
const dimensions = (...values) => values.map(measure).join(" × ");
const views = {
  angle: [0.49, 0.465],
  front: [0, 0],
  right: [Math.PI / 2, 0],
  back: [Math.PI, 0],
  left: [-Math.PI / 2, 0],
  top: [0, Math.PI / 2],
  bottom: [0, -Math.PI / 2],
};
const home = { zoom: 1, panX: 0, panY: 0 };
const icons = {
  cube: "M12 2 2 7v10l10 5 10-5V7L12 2ZM2 7l10 5 10-5M12 12v10",
  ruler: "m3 15 12-12 6 6L9 21zM6 12l3 3m0-6 2 2m1-5 3 3",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 8h8v8H8Z",
  expand: "M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",
  shrink: "M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6",
  layers: "m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5",
  reset: "M3 10a9 9 0 1 1 2 8M3 4v6h6",
  close: "m6 6 12 12M6 18 18 6",
  pull: "M4 4h12v4m-5 8H4V4m6 6h10v10H10zM16 10h4v4m-7 3 7-7",
  focus:
    "m12 6 6 3v6l-6 3-6-3V9l6-3Zm-6 3 6 3 6-3m-6 3v6M2 7V2h5m10 0h5v5m0 10v5h-5M7 22H2v-5",
};
function icon(el, key) {
  // The path strings above are fixed UI icons.
  el.querySelector("svg")?.remove();
  el.insertAdjacentHTML(
    "afterbegin",
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      icons[key] +
      '"/></svg>',
  );
}
function text(tag, label) {
  const e = document.createElement(tag);
  e.textContent = label;
  return e;
}
function facts(rows) {
  const list = document.createElement("dl");
  for (const row of rows) {
    const dd = document.createElement("dd");
    dd.append(row[1]);
    list.append(text("dt", row[0]), dd);
  }
  return list;
}
function partReadout(part, layout, edit) {
  const { cabinet, cut, face, plan, row, door, size } = part;
  const name =
    "Cabinet " +
    (cabinet + 1) +
    (cut.row !== null ? " · Drawer " + (cut.row + 1) : "");
  const stage = face ? "fronts" : row ? "boxes" : "cabinets";
  $("partEdit").textContent =
    "Edit in " + (face ? "Fronts" : row ? "Drawer boxes" : "Cabinets") + " →";
  $("partEdit").onclick = () => edit(cabinet, stage, cut.row ?? 0);
  $("partOpen").hidden = !row && !door;
  if (part.preview) {
    $("partReadout").replaceChildren(
      text("small", name),
      text("h2", part.name),
      text(
        "p",
        "Fit preview with " +
          part.preview +
          ". Resolve the fit in Drawer boxes to include these parts in Shop.",
      ),
    );
    return;
  }
  const extra = [];
  if (face) {
    extra.push(
      ["Finished", dimensions(size[0], size[2])],
      ["Band per edge", measure(band)],
      ["Front gap", measure(gap)],
    );
  } else if (row) {
    const spec = plan.construction;
    const recess = tape(plan.hardware.recess, 64);
    extra.push(
      [
        "Groove",
        measure(spec.groove) + " deep × " + measure(spec.bottomStock) + " wide",
      ],
      [
        "Above base",
        recess.startsWith("≈")
          ? recess + " · " + formatLength(plan.hardware.recess, "mm")
          : recess,
      ],
      [
        "Joint",
        spec.joint === "rabbet"
          ? "Locking rabbet · " + measure(spec.lip) + " lip"
          : "Pocket screws",
      ],
      ["Runner", measure(plan.length) + " · " + spec.slide],
      ["Clear above", tape(row.above, plan.tapeIncrement || 64)],
    );
  } else {
    extra.push(
      ["Clear width", measure(layout.clear)],
      ["Clear depth", measure(layout.clearDepth)],
    );
    if (layout.back === "inset")
      extra.push(["Back setback", measure(layout.setback)]);
  }
  const qty = cut.qty * repeats;
  const link = text("button", cut.code + " ↗");
  const full = !shopParts($("cutScope").value)[cut.category];
  link.className = "box-link";
  link.title =
    "Find " + cut.code + " in " + (full ? "the full project" : "Shop");
  link.setAttribute("aria-label", link.title);
  link.onclick = () => {
    if (full) $("cutScope").value = "all";
    edit(cabinet, "shop", cut.row ?? 0);
    const group = $("cutChecklist").querySelector(
      '[data-cab="' + cabinet + '"]',
    );
    group.populate();
    group.open = true;
    const line = $("cut-" + cut.code);
    line.focus({ preventScroll: true });
    line.scrollIntoView({ block: "center" });
  };
  const id = document.createDocumentFragment();
  id.append(link, " · " + qty + (qty === 1 ? " piece" : " pieces"));
  const cutSize = document.createDocumentFragment();
  const exact = dimensions(cut.along, cut.across);
  cutSize.append(exact);
  const reference = [cut.along, cut.across].map((n) => tape(n, 64)).join(" × ");
  if (reference !== exact) cutSize.append(text("small", reference));
  const finish = document.createElement("span");
  finish.id = "partFinish";
  finish.dataset.group = face ? "fronts" : row ? "drawers" : "cabinets";
  $("partReadout").replaceChildren(
    text("small", name),
    text("h2", part.name),
    facts([
      [full ? "Full cut list" : "Cut ID", id],
      ["Cut size", cutSize],
      ["Stock", measure(cut.t) + (cut.estimate ? " · verify thickness" : "")],
      ...(Math.abs(cut.nominal - cut.t) > 1e-8
        ? [["Nominal", measure(cut.nominal)]]
        : []),
      ["Grain", "Along " + cut.axes[0].toLowerCase()],
      ["Finish", finish],
    ]),
    facts(extra),
  );
}

function dimensionLabel(x, y, label, width) {
  return `<g transform="translate(${x} ${y})"><rect x="${-width / 2}" y="-10" width="${width}" height="20" rx="4"/><text y="4">${label}</text></g>`;
}

// Attach a leader to the air between two wooden boxes, including runner space.
function gapLines(camera, plan) {
  const at = (z) => camera.project([0, 1, plan.opening.floor + z]);
  const x = at(0)[0];
  const end = Math.min(camera.width - 5, camera.project([0, depth, 0])[0] + 90);
  let content = "",
    last = -20;
  const gaps = boxGaps(plan);
  for (const [i, { upper, lower }] of gaps.entries()) {
    const top = at(upper)[1],
      bottom = at(lower)[1];
    const y = (top + bottom) / 2;
    if (y < 11 || y > camera.height - 11) continue;
    const label = tape(upper - lower, plan.tapeIncrement || 64);
    const width = label.length * 6.7 + 16;
    if (end - width < x || x < 0) continue;
    const high = camera.height - 11 - (gaps.length - i - 1) * 23;
    const labelY = Math.max(last + 23, Math.min(y, Math.max(high, 11)));
    if (labelY > camera.height - 11) break;
    content +=
      `<path class="air" d="M${x - 5} ${top}h10m-5 0V${bottom}m-5 0h10 M${x} ${y}L${end - width} ${labelY}"/>` +
      dimensionLabel(end - width / 2, labelY, label, width);
    last = labelY;
  }
  $("modelLines").innerHTML = content;
}

// Place aligned witness marks on the silhouette, suppressing edge-on
// dimensions and collisions while the camera is moving.
function dimensionLines(camera, points, size, axes) {
  const labels = [],
    projected = points.map(camera.project);
  const cx = projected.reduce((s, p) => s + p[0] / 8, 0),
    cy = projected.reduce((s, p) => s + p[1] / 8, 0);
  let content = "";
  for (const axis of axes) {
    const mask = 1 << axis;
    const dx = projected[mask][0] - projected[0][0],
      dy = projected[mask][1] - projected[0][1];
    const length = Math.hypot(dx, dy);
    if (length < 26) continue;
    let nx = -dy / length,
      ny = dx / length;
    if (
      (axis === 0 && ny > 0) ||
      (axis === 1 && nx < 0) ||
      (axis === 2 && nx > 0)
    ) {
      nx = -nx;
      ny = -ny;
    }
    let corner,
      score = -Infinity;
    for (let i = 0; i < 8; i++) {
      if (i & mask) continue;
      const [x, y] = projected[i];
      const dist = (x - cx) * nx + (y - cy) * ny;
      if (dist > score) {
        score = dist;
        corner = [x, y];
      }
    }
    const label = tape(size[axis], 64);
    const width = label.length * 6.7 + 14;
    if (length < width * 0.85 && Math.abs(dy) < 26) continue;
    const margin = camera.width < 540 ? 15 : 22;
    const x = corner[0] + nx * margin,
      y = corner[1] + ny * margin;
    const mid = x + dx / 2,
      my = y + dy / 2;
    if (mid < 0 || mid > camera.width || my < 10 || my > camera.height - 10)
      continue;
    const mx = clamp(mid, width / 2 + 3, camera.width - width / 2 - 3);
    if (
      labels.some(
        ([a, b, w]) =>
          Math.abs(mx - a) < (w + width) / 2 + 5 && Math.abs(my - b) < 22,
      )
    )
      continue;
    labels.push([mx, my, width]);
    const tick = (x, y) =>
      "M" +
      (x - nx * (margin - 5)) +
      " " +
      (y - ny * (margin - 5)) +
      "L" +
      (x + nx * 4) +
      " " +
      (y + ny * 4);
    const line =
      "M" +
      x +
      " " +
      y +
      "l" +
      dx +
      " " +
      dy +
      tick(x, y) +
      tick(x + dx, y + dy);
    content +=
      '<path d="' + line + '"/>' + dimensionLabel(mx, my, label, width);
  }
  $("modelLines").innerHTML = content;
}

let viewer;
export function refreshReview() {
  viewer?.request();
}
export function showReview(cases, cabinets, layouts, builds, opened, edit) {
  $("studio").hidden = !cases;
  $("reviewModes").hidden =
    !cases || !builds.some((build) => build?.plan || build?.proposal);
  if (!cases) {
    viewer?.leave();
    viewer?.reset();
    $("modelHelp").hidden = true;
    return;
  }
  viewer ??= createViewer();
  const previews = builds.flatMap((b, i) =>
    b.proposal ? ["Cabinet " + (i + 1) + " · " + b.proposalNote] : [],
  );
  $("modelWarning").hidden = !previews.length;
  $("modelWarning").textContent = "Fit preview · " + previews.join(" / ");
  $("drawingWarning").hidden = !previews.length;
  $("drawingWarning").textContent = " " + $("modelWarning").textContent;
  const view = builds.map((b) => (b.proposal ? { ...b, plan: b.proposal } : b));
  viewer.update(cases, cabinets, layouts, view, opened, edit);
}

function createViewer() {
  const root = $("studio"),
    canvas = $("modelCanvas"),
    tip = $("modelTip"),
    picker = $("modelPart");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let engine,
    parts = [],
    cases,
    edit,
    section,
    poses = [],
    selected = null,
    hovered = null;
  let first = true,
    opened = false,
    expanded = false,
    isolated = false,
    showDims = true;
  let frame = 0,
    camera,
    previousCamera,
    pendingPick,
    gesture;
  const state = {
    ...home,
    yaw: views.angle[0],
    pitch: views.angle[1],
    spread: 0,
    pull: 0,
    transition: 1,
  };
  const motions = new Map();
  const pointers = new Map();
  const gutter = () => (section && !(isolated && selected) ? 72 : 0);
  for (const node of root.querySelectorAll("[data-icon]"))
    icon(node, node.dataset.icon);
  function request() {
    if (!frame && engine) frame = requestAnimationFrame(draw);
  }
  function change(values, ms = 0, delay = 0) {
    const start = performance.now() + delay;
    for (const [key, to] of Object.entries(values)) {
      motions.delete(key);
      if (ms && !reduce.matches && state[key] != null && state[key] !== to)
        motions.set(key, { from: state[key], to, ms, start });
      else state[key] = to;
    }
    request();
  }
  function target(key) {
    return motions.get(key)?.to ?? state[key] ?? 0;
  }
  function active(node, on) {
    node.setAttribute("aria-pressed", String(on));
  }
  function actionKey(p) {
    return p.door ? "door-" + p.cabinet : p.drawer;
  }
  function describeFronts() {
    const doors = parts.some((p) => p.door && target(actionKey(p)));
    const drawers = parts.some((p) => p.drawer && target(p.drawer));
    const position =
      doors && drawers
        ? "doors and drawers open"
        : doors
          ? "doors open"
          : drawers
            ? "drawers pulled forward"
            : "fronts closed";
    const detail = parts.some((p) => p.door || p.drawer)
      ? " with " + position
      : "";
    canvas.setAttribute(
      "aria-label",
      "3D cabinet assembly" +
        detail +
        " · " +
        parts.length +
        " selectable pieces",
    );
  }
  function controls() {
    const amount = Math.round(state.spread * 100);
    $("modelSpread").value = amount;
    $("modelAmount").value = amount + "%";
    active($("modelExplode"), target("spread") > 0);
    if (!selected) return;
    const part = selected;
    $("partTravel").value = Math.round(state.pull * 100);
    active($("partPull"), target("pull") > 0);
    const open = $("partOpen");
    const action =
      (target(actionKey(part)) ? "Close " : "Open ") +
      (part.door ? "door" : "drawer");
    // Replacing the text during a press cancels the click in WebKit.
    if (open.textContent !== action) open.textContent = action;
    open.disabled = target("spread") > 0 || isolated;
    $("partTravel").disabled = $("partPull").disabled = isolated;
    active($("partIsolate"), isolated);
    $("partIsolate").lastChild.data = isolated ? "Show all" : "Isolate";
  }
  function resetHover() {
    hovered = null;
    pendingPick = null;
    tip.hidden = true;
    canvas.style.cursor = "";
  }
  function hover() {
    const p = pendingPick;
    pendingPick = null;
    if (!p || !engine || !camera || gesture || motions.size) return;
    const part = engine.pick(p.x, p.y);
    if (hovered !== part) {
      hovered = part;
      request();
    }
    tip.hidden = !part;
    canvas.style.cursor = part ? "pointer" : "grab";
    if (!part) return;
    tip.textContent =
      (part.preview ? "Preview" : part.cut.code) +
      " · " +
      part.name +
      (part === selected && !isolated ? " · Drag to pull out" : "");
    tip.style.left =
      clamp(p.x + 14, 6, canvas.clientWidth - tip.offsetWidth - 6) + "px";
    tip.style.top = (p.y > 50 ? p.y - 42 : p.y + 17) + "px";
  }
  function draw(now) {
    frame = 0;
    if (!engine || !parts.length || !canvas.clientWidth || !canvas.clientHeight)
      return;
    for (const [key, m] of motions) {
      const t = clamp((now - m.start) / m.ms, 0, 1);
      state[key] = m.from + (m.to - m.from) * t * t * (3 - 2 * t);
      if (t === 1) motions.delete(key);
    }
    for (const p of parts) {
      poses[p.index] = placePart(
        p,
        state[actionKey(p)] ?? 0,
        state.spread,
        p === selected ? state.pull : 0,
      );
    }
    const only = isolated && selected;
    const assembly = section || parts;
    const visible = only ? [only] : assembly;
    const args = [state, canvas.clientWidth, canvas.clientHeight];
    camera = modelCamera(visible, poses, ...args, gutter());
    if (previousCamera && state.transition < 1) {
      const t = state.transition;
      camera.focus = camera.focus.map(
        (v, i) => previousCamera.focus[i] * (1 - t) + v * t,
      );
      camera.scale = previousCamera.scale ** (1 - t) * camera.scale ** t;
      camera.far = Math.max(previousCamera.far, camera.far);
    }
    try {
      engine.draw(
        camera,
        poses,
        visible,
        selected,
        hovered,
        !!motions.size || !!gesture?.moved,
      );
    } catch (error) {
      fallback(error);
      return;
    }
    controls();
    if (state.transition < 1 || selected?.preview)
      $("modelLines").replaceChildren();
    else if (section && !selected) {
      if (showDims && camera.basis[2][0] > 0.99999)
        gapLines(camera, section[0].plan);
      else $("modelLines").replaceChildren();
    } else if (showDims && (!state.spread || selected)) {
      const size = selected?.size ?? [cases.built, depth, height];
      const center = selected
        ? poses[selected.index]
        : [cases.built / 2, depth / 2, height / 2, 0];
      const axes = selected
        ? [selected.grain, 3 - selected.grain - selected.ply]
        : [0, 2, 1];
      dimensionLines(camera, corners(size, center), size, axes);
    } else $("modelLines").replaceChildren();
    if (motions.size) request();
  }
  function orient(name, ms = 480) {
    const [yaw, pitch] = views[name];
    const delta = yaw - state.yaw;
    change(
      {
        ...home,
        yaw: state.yaw + Math.atan2(Math.sin(delta), Math.cos(delta)),
        pitch,
      },
      ms,
    );
    $("modelView").value = name;
    resetHover();
  }
  function reframe() {
    previousCamera = camera;
    change({ transition: 0 });
    change({ transition: 1 }, 480);
  }
  function cutaway(on) {
    reframe();
    if (on) {
      const i = Number(
        $("reviewGaps").querySelector("[aria-pressed=true]").dataset.cab,
      );
      // The two sides lead each cabinet's contiguous block of boards.
      section = parts.filter(
        (p) => p.cabinet === i && p.cut.name !== "Cabinet sides",
      );
      $("exitSection").querySelector("span").textContent =
        "Cabinet " + (i + 1) + " · Cutaway";
      change({ spread: 0, pull: 0 }, 400);
      orient("right");
    } else {
      section = null;
      orient("angle");
    }
    $("exitSection").hidden = !on;
    active($("modelSection"), on);
  }
  function solo(value) {
    isolated = value;
    $("modelSpread").disabled = $("modelExplode").disabled = isolated;
    reframe();
    change(home, 480);
    if (value) {
      const normal = selected.pull;
      const angle = poses[selected.index]?.[3] ?? 0;
      // Look into the groove on a box wall and follow a door's current swing.
      const yaw =
        selected.ply === 2
          ? 0.38
          : Math.atan2(normal[0], -normal[1]) +
            angle +
            (selected.outline ? Math.PI : 0) +
            0.28;
      change(
        {
          yaw:
            state.yaw +
            Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw)),
          pitch: selected.ply === 2 ? 1.17 : 0.33,
        },
        480,
      );
      $("modelView").value = "angle";
    } else orient(section ? "right" : "angle");
  }
  function select(part) {
    resetHover();
    if (section && part && !section.includes(part)) cutaway(false);
    if (isolated) solo(false);
    selected = part;
    change({ pull: 0 });
    picker.value = part?.key ?? "";
    $("partInspector").hidden = $("partClear").hidden = !part;
    $("modelSummary").hidden = !!part;
    if (part) {
      partReadout(part, cases.frames[part.cabinet], (i, stage, r) => {
        if (expanded) expand(false);
        edit(i, stage, r);
      });
      $("finishPanel").open = false;
      showFinishes(part.face ? "fronts" : part.row ? "drawers" : "cabinets");
    }
    controls();
  }
  function openParts(animate) {
    const seen = new Set();
    for (const p of parts) {
      const key = actionKey(p);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      state[key] ??= 0;
      const delay = p.row
        ? Math.min(
            210,
            (opened ? p.plan.count - p.cut.row - 1 : p.cut.row) * 54 +
              p.cabinet * 22,
          )
        : 0;
      change({ [key]: opened && !p.door ? 1 : 0 }, animate ? 620 : 0, delay);
    }
    describeFronts();
  }
  function reset() {
    motions.clear();
    change({ transition: 1 });
    if (section) cutaway(false);
    pointers.clear();
    gesture = null;
    select(null);
    change({ spread: 0 }, 450);
    orient("angle");
    openParts(true);
  }
  function explode(v, ms) {
    if (section) cutaway(false);
    if (isolated) solo(false);
    change({ spread: v, pull: 0, ...home }, ms);
  }
  function expand(value) {
    expanded = value;
    root.classList.toggle("expanded", value);
    const modes = $("reviewModes");
    if (value) root.querySelector(".part-pane").prepend(modes);
    else $("review").querySelector(".review-title").append(modes);
    const toggle = $("modelExpand");
    const title = (value ? "Exit expanded" : "Expand") + " viewer";
    toggle.title = title;
    toggle.setAttribute("aria-label", title);
    icon(toggle, value ? "shrink" : "expand");
    for (let node = root; node !== document.body; node = node.parentElement)
      for (const sibling of node.parentElement.children)
        if (sibling !== node) sibling.inert = value;
    toggle.focus({ preventScroll: true });
    request();
  }
  function fallback(error) {
    if (error) console.warn("Using cabinet drawing", error);
    engine = null;
    if (section) cutaway(false);
    if (expanded) expand(false);
    root.classList.add("drawing-mode");
    $("reviewDrawing").hidden = false;
    $("modelHelp").hidden = true;
    select(null);
  }
  function start() {
    try {
      const gl = canvas.getContext("webgl2", {
        alpha: false,
        antialias: false,
      });
      if (!gl) return fallback();
      engine = renderer(gl);
      if (parts.length) engine.load(parts);
      root.classList.remove("drawing-mode");
      $("reviewDrawing").hidden = true;
      $("modelHelp").hidden = false;
      request();
    } catch (error) {
      fallback(error);
    }
  }
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    fallback();
  });
  canvas.addEventListener("webglcontextrestored", start);
  new ResizeObserver(request).observe(canvas);
  start();

  function update(c, cabs, faces, builds, open, editCabinet) {
    if (section) cutaway(false);
    cases = c;
    edit = editCabinet;
    const items = reviewParts(c, cabs, faces, builds);
    const changed =
      parts.length !== items.length ||
      items.some(
        (p, i) => p.key !== parts[i].key || p.preview !== parts[i].preview,
      );
    parts = items;
    if (changed) {
      motions.clear();
      picker.replaceChildren(new Option("All parts", ""));
      let group;
      for (const p of parts) {
        if (!group || group.dataset.cab !== String(p.cabinet)) {
          group = document.createElement("optgroup");
          group.label = "Cabinet " + (p.cabinet + 1);
          group.dataset.cab = p.cabinet;
          picker.append(group);
        }
        const label =
          p.cut.row === null ? p.name : "D" + (p.cut.row + 1) + " · " + p.name;
        group.append(
          new Option(
            (p.preview ? "Preview" : p.cut.code) + " · " + label,
            p.key,
          ),
        );
      }
      change({ spread: 0, transition: 1, ...home });
      if (!first) orient("angle", 0);
    }
    const planned = parts.filter((p) => !p.preview).length;
    $("pieceCount").textContent =
      planned +
      (repeats > 1 ? " per set" : " pieces") +
      (planned < parts.length ? " + preview" : "");
    const overview = $("assemblyStats");
    $("modelSection").hidden = $("reviewGaps").hidden;
    overview.hidden = !$("reviewGaps").hidden;
    overview.replaceChildren(
      text("h2", "Assembled set"),
      facts([
        ["Cabinets", cabs.length],
        ["Width", caseSize(c.built, c.precision)],
        ["Height", measure(height)],
        ["Closed depth", measure(closedDepth)],
        ["Wall stock", measure(stock)],
      ]),
    );
    const keep = selected && items.find((p) => p.key === selected.key);
    if (changed || !keep) select(null);
    else {
      selected = keep;
      partReadout(keep, cases.frames[keep.cabinet], (i, s, r) => {
        if (expanded) expand(false);
        edit(i, s, r);
      });
      showFinishes();
    }
    if (!engine) return;
    try {
      engine.load(parts);
    } catch (error) {
      fallback(error);
      return;
    }
    $("modelHelp").hidden = false;
    if (first) {
      change({ yaw: 0.21, pitch: 0.26 });
      orient("angle", 950);
    }
    if (first || changed || open !== opened) {
      if (isolated) solo(false);
      change({ spread: 0, pull: 0 }, 520);
      opened = open;
      openParts(true);
    }
    first = false;
    request();
  }
  function zoom(ratio, x, y = canvas.clientHeight / 2, ms = 0) {
    const current = target("zoom"),
      next = clamp(current * ratio, 0.45, 8);
    const k = next / current;
    const centerX = (canvas.clientWidth - gutter()) / 2;
    change(
      {
        zoom: next,
        panX: target("panX") * k + (1 - k) * ((x ?? centerX) - centerX),
        panY: target("panY") * k + (1 - k) * (y - canvas.clientHeight / 2),
      },
      ms,
    );
    resetHover();
  }
  function move(dx, dy, pan) {
    if (pan) change({ panX: state.panX + dx, panY: state.panY + dy });
    else {
      const speed = 3.7 / Math.max(360, canvas.clientWidth);
      change({
        yaw: state.yaw - dx * speed,
        pitch: clamp(state.pitch + dy * speed, -Math.PI / 2, Math.PI / 2),
      });
      $("modelView").value = "angle";
    }
  }
  const position = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  function midpoint() {
    const [a, b] = pointers.values();
    return b
      ? {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          d: Math.hypot(a.x - b.x, a.y - b.y),
        }
      : a;
  }
  canvas.onpointerdown = (e) => {
    if (e.button > 1 || !camera || !engine) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, position(e));
    const point = midpoint();
    const pan = e.shiftKey || e.button === 1;
    const pulling =
      selected &&
      !isolated &&
      !pan &&
      !point.d &&
      engine.pick(point.x, point.y) === selected;
    gesture = { point, pan, pulling, moved: pointers.size > 1 };
    resetHover();
  };
  canvas.onpointermove = (e) => {
    const coord = position(e);
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === "mouse" && !gesture && !motions.size) {
        if (!pendingPick) requestAnimationFrame(hover);
        pendingPick = coord;
      }
      return;
    }
    pointers.set(e.pointerId, coord);
    const a = gesture.point,
      b = midpoint();
    const dx = b.x - a.x,
      dy = b.y - a.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
    if (a.d && b.d) zoom(b.d / a.d, b.x, b.y);
    if (gesture.pulling && selected) {
      const pose = poses[selected.index];
      const start = camera.project(pose),
        end = camera.project(selected.pull.map((n, i) => pose[i] + n));
      const u = end[0] - start[0],
        v = end[1] - start[1],
        length = Math.hypot(u, v);
      const advance = length > 1 ? (dx * u + dy * v) / length : -dy;
      if (!gesture.moved && Math.abs(advance) < Math.hypot(dx, dy) * 0.65)
        gesture.pulling = false;
      else
        change({
          pull: clamp(
            state.pull + advance / Math.min(canvas.clientWidth * 0.45, 245),
            0,
            1,
          ),
        });
    }
    if (!gesture.pulling) move(dx, dy, gesture.pan || pointers.size > 1);
    gesture.point = b;
    gesture.moved = true;
    canvas.style.cursor = "grabbing";
  };
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size) {
      gesture = { point: midpoint(), moved: true };
      return;
    }
    if (!gesture.moved && e.type === "pointerup" && engine) {
      const p = position(e);
      const part = engine.pick(p.x, p.y);
      if (part !== selected) {
        select(part);
        if (
          part &&
          !expanded &&
          root.getBoundingClientRect().top > 40 &&
          window.innerWidth <= 610
        )
          root.scrollIntoView({
            block: "start",
            behavior: reduce.matches ? "instant" : "smooth",
          });
      }
    }
    gesture = null;
    resetHover();
    request();
  }
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      end;
  canvas.ondblclick = () => {
    if (selected && !gesture) solo(!isolated);
  };
  canvas.onpointerleave = () => {
    if (!gesture) {
      resetHover();
      request();
    }
  };
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      const p = position(e);
      zoom(
        Math.exp(
          -clamp(e.deltaY * (e.deltaMode === 1 ? 0.04 : 0.0018), -0.36, 0.36),
        ),
        p.x,
        p.y,
      );
    },
    { passive: false },
  );
  canvas.onkeydown = (e) => {
    const arrows = {
      ArrowLeft: [-30, 0],
      ArrowRight: [30, 0],
      ArrowUp: [0, -30],
      ArrowDown: [0, 30],
    };
    if (e.key in arrows) move(...arrows[e.key], e.shiftKey);
    else if (e.key === "Home") reset();
    else if (["+", "=", "-"].includes(e.key)) zoom(e.key === "-" ? 0.8 : 1.25);
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown", (e) => {
    if (
      e.key !== "Escape" ||
      $("review").hidden ||
      document.querySelector("dialog[open]")
    )
      return;
    if ($("finishPanel").open) {
      $("finishPanel").open = false;
      $("finishPanel").querySelector("summary").focus();
    } else if (isolated) solo(false);
    else if (section) cutaway(false);
    else if (expanded) expand(false);
    else if (selected) select(null);
  });
  $("modelView").onchange = (e) => orient(e.target.value);
  $("modelSection").onclick = () => {
    cutaway(!section);
    if (!expanded && root.getBoundingClientRect().top < 0)
      root.scrollIntoView({
        block: "start",
        behavior: reduce.matches ? "instant" : "smooth",
      });
  };
  $("exitSection").onclick = () => {
    if (isolated) solo(false);
    cutaway(false);
    canvas.focus({ preventScroll: true });
  };
  $("reviewGaps").addEventListener("click", (e) => {
    if (section && e.target.closest("button")) cutaway(true);
  });
  $("modelDims").onclick = (e) => {
    showDims = !showDims;
    active(e.currentTarget, showDims);
    request();
  };
  $("modelFit").onclick = () => change(home, 400);
  $("modelExpand").onclick = () => expand(!expanded);
  $("modelMinus").onclick = () => zoom(0.8, undefined, undefined, 280);
  $("modelPlus").onclick = () => zoom(1.25, undefined, undefined, 280);
  $("modelExplode").onclick = () => explode(target("spread") ? 0 : 1, 820);
  $("modelSpread").oninput = (e) => explode(e.target.value / 100);
  $("modelReset").onclick = reset;
  $("reviewModes").addEventListener("click", (e) => {
    if (!e.target.closest("button")) return;
    if (isolated) solo(false);
    change({ spread: 0, pull: 0 }, 520);
    openParts(true);
  });
  picker.onchange = () => select(parts.find((p) => p.key === picker.value));
  $("partClear").onclick = () => {
    select(null);
    picker.focus({ preventScroll: true });
  };
  $("partTravel").oninput = (e) => change({ pull: e.target.value / 100 });
  $("partIsolate").onclick = () => solo(!isolated);
  $("partPull").onclick = () => change({ pull: target("pull") ? 0 : 1 }, 540);
  $("partOpen").onclick = () => {
    const key = actionKey(selected);
    change({ [key]: target(key) ? 0 : 1, pull: 0 }, 650);
    describeFronts();
  };
  return {
    update,
    request,
    reset,
    leave() {
      if (expanded) expand(false);
      resetHover();
      pointers.clear();
      gesture = null;
    },
  };
}
export function leaveReview() {
  viewer?.leave();
}
