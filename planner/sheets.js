import { passes, stripPack } from "../src/cut-plan.js";
import { EPS, inchSteps } from "../src/shop-measure.js";
import { materialKey } from "./stock.js";
import { measure, onMark, repeats, tape, units } from "./layout.js";

const node = (tag, text) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  return el;
};

export function showOnSheet(number, code, link) {
  const target = document.getElementById("sheet-" + number);
  const back = node("button", "Back to " + code + " ↑");
  back.className = "back-to-part";
  function clear() {
    document.querySelector(".back-to-part")?.remove();
    for (const part of document.querySelectorAll("#sheetPlans .located"))
      part.classList.remove("located");
  }
  clear();
  for (const part of target.querySelectorAll(
    '[data-part="' + code + '"], [data-cut="' + code + '"]',
  ))
    part.classList.add("located");
  back.onclick = () => {
    clear();
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: "center" });
  };
  target.querySelector(".sheet-title").append(back);
  const map = target.querySelector(".map-window");
  const rect = map.querySelector(".located").getBoundingClientRect();
  map.scrollLeft +=
    rect.x +
    rect.width / 2 -
    map.getBoundingClientRect().x -
    map.clientWidth / 2;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}

// Stock stays landscape with the grain along the long edge. The optimizer
// returns coordinates in strip order, so transpose the cross-first result.
function sheetMap(sheet, number, title) {
  const { rawW, rawH, edgeTrim: e, crossFirst: turn } = sheet;
  const image = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  image.setAttribute("viewBox", "-6 -4 104 54");
  image.setAttribute("role", "img");
  image.setAttribute(
    "aria-label",
    title + " · cutting layout, grain left to right",
  );
  function draw(tag, attrs, text) {
    const el = document.createElementNS(image.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    image.append(el);
    return el;
  }
  function label(x, y, size, text, rotate = false) {
    draw(
      "text",
      {
        x,
        y,
        fill: "#193332",
        "font-size": size,
        "font-weight": 600,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        transform: rotate ? "rotate(-90 " + x + " " + y + ")" : "",
      },
      text,
    );
  }
  draw("rect", {
    width: rawW,
    height: rawH,
    fill: "#cfcbc2",
    stroke: "#394942",
    "stroke-width": 0.22,
  });
  draw("rect", {
    x: e,
    y: e,
    width: rawW - 2 * e,
    height: rawH - 2 * e,
    fill: "#faf8f0",
    stroke: "#6a736b",
    "stroke-width": 0.11,
  });
  for (const [i, strip] of sheet.strips.entries()) {
    const mid = e + strip.y + strip.ripDim / 2;
    const id = stripId(number, i);
    if (strip.ripDim >= (turn ? id.length * 1.15 : 1.7))
      label(
        turn ? mid : -3,
        turn ? -1.8 : mid,
        Math.min(1.75, 7 / id.length),
        id,
      );
  }
  for (const p of sheet.panels) {
    const [x, y, w, h] = turn
      ? [p.y + e, p.x + e, p.h, p.w]
      : [p.x + e, p.y + e, p.w, p.h];
    const group = draw("rect", {
      x,
      y,
      width: w,
      height: h,
      fill: p.color,
      stroke: "#434f4b",
      "stroke-width": 0.1,
      "data-part": p.label,
    });
    const title = document.createElementNS(image.namespaceURI, "title");
    title.textContent =
      p.label + " · " + p.name + " · " + measure(w) + " × " + measure(h);
    group.append(title);
    const tall = w < 6 && h > w;
    const length = tall ? h : w,
      span = tall ? w : h;
    const font = Math.min(1.8, span * 0.78, length / (p.label.length * 0.7));
    if (font < 0.95) continue;
    const size = [w, h]
      .map((n) => (units === "in" ? tape(n, sheet.precision) : measure(n)))
      .join(" × ");
    const fits = !tall && span >= 4 && length > size.length * 0.85;
    const cx = x + w / 2,
      cy = y + h / 2;
    const name = p.name
      .replace("Drawer ", "D")
      .replace("decorative front", "face");
    const showName = fits && !tall && h > 7 && w > name.length * 0.75;
    label(cx, cy - (showName ? 2 : fits ? 0.8 : 0), font, p.label, tall);
    if (showName) label(cx, cy, 1.25, name);
    if (fits) label(cx, cy + (showName ? 1.8 : 0.95), 1.25, size);
  }
  for (const { x, y, w, h } of sheet.offcuts) {
    const length = Math.max(w, h),
      breadth = Math.min(w, h);
    if (breadth < 5 || length < 12) continue;
    const size = measure(w) + " × " + measure(h);
    const cx = e + x + w / 2,
      cy = e + y + h / 2;
    const fits = length >= size.length * 0.95 + 1;
    const dx = fits && h > w ? 1 : 0,
      dy = fits && w >= h ? 1 : 0;
    label(cx - dx, cy - dy, 1.5, "Offcut", h > w);
    if (fits) label(cx + dx, cy + dy, 1.55, size, h > w);
  }
  for (const strip of sheet.strips) {
    const end = strip.y + strip.ripDim;
    if (end >= sheet.maxH - EPS) continue;
    const n = e + end;
    draw("line", {
      x1: turn ? n : e,
      y1: turn ? e : n,
      x2: turn ? n : e + sheet.run,
      y2: turn ? e + sheet.run : n,
      stroke: "#864527",
      "stroke-width": 0.22,
      "stroke-dasharray": "1 .58",
    });
  }
  if (sheet.run < sheet.maxW - EPS) {
    const n = e + sheet.run;
    draw("line", {
      x1: turn ? e : n,
      y1: turn ? n : e,
      x2: turn ? rawW - e : n,
      y2: turn ? n : rawH - e,
      stroke: "#814524",
      "stroke-width": 0.22,
      "stroke-dasharray": ".8 .45",
    });
  }
  return image;
}

function stripId(sheetNumber, index) {
  let suffix = "";
  for (let n = index + 1; n; n = Math.floor((n - 1) / 26))
    suffix = String.fromCharCode(65 + ((n - 1) % 26)) + suffix;
  return sheetNumber + "-" + suffix;
}

// Combine adjacent matches only. The order must still match the drawing.
function consecutive(items, key) {
  const runs = [];
  for (const item of items) {
    const last = runs.at(-1);
    if (last && last.item[key] === item[key]) last.count++;
    else runs.push({ item, count: 1 });
  }
  return runs;
}
// Hardware deductions can produce fractions between even the finest tape marks.
function cutSize(value, precision) {
  const exact = measure(value).replaceAll(" ", "\u00a0");
  if (units !== "in" || !inchSteps.includes(precision) || onMark(value, 64))
    return exact;
  return exact + " (" + tape(value, precision).replaceAll(" ", "\u00a0") + ")";
}
function stops(items, axis, precision) {
  const list = node("strong");
  for (const { item, count } of consecutive(items, axis)) {
    if (list.lastElementChild) list.lastElementChild.append(" · ");
    list.append(
      node("span", count + "\u00a0×\u00a0" + cutSize(item[axis], precision)),
    );
  }
  return list;
}

// On a phone a thinner slot cannot fit even a rotated part ID.
const minLabelFraction = 0.055;
function stripDrawing(sheet, strip, id) {
  const bar = node("div");
  bar.className = "strip-bar";
  bar.setAttribute("role", "img");
  bar.setAttribute(
    "aria-label",
    "Strip " +
      id +
      " in cutting order · " +
      strip.panels.map((p) => p.label + " " + measure(p.crossDim)).join(", "),
  );
  for (const p of strip.panels) {
    const part = node("span");
    const fraction = p.crossDim / sheet.run;
    part.style.left = (100 * p.stripX) / sheet.run + "%";
    part.style.width = 100 * fraction + "%";
    part.style.backgroundColor = p.color;
    part.title = p.label + " · " + p.name + " · " + measure(p.crossDim);
    part.dataset.cut = p.label;
    const label = node("b", p.label);
    if (fraction < 0.23) label.className = "turned";
    if (fraction >= minLabelFraction) part.append(label);
    if (fraction >= 0.32 && measure(p.crossDim).length < fraction * 41)
      part.append(node("span", measure(p.crossDim)));
    bar.append(part);
  }
  return bar;
}

function sheetPage(sheet, number, count, copies, scopeLabel) {
  const page = node("article");
  page.className = "sheet-page";
  page.id = "sheet-" + number;
  page.tabIndex = -1;
  const title =
    "Sheet " +
    number +
    " of " +
    count +
    " · " +
    measure(sheet.stock) +
    " stock" +
    (Math.abs(sheet.nominal - sheet.stock) > EPS
      ? " (" + measure(sheet.nominal) + " nominal)"
      : "") +
    (sheet.estimate ? " · verify thickness" : "") +
    (scopeLabel ? " · " + scopeLabel : "");
  const info = node("div");
  info.className = "sheet-title";
  info.append(
    node("h3", title),
    node(
      "p",
      sheet.panels.length +
        (sheet.panels.length === 1 ? " piece · " : " pieces · ") +
        sheet.cuts +
        (sheet.cuts === 1 ? " cut · " : " cuts · ") +
        ((100 * sheet.partArea) / (sheet.rawW * sheet.rawH)).toFixed(1) +
        "% used" +
        (copies > 1 ? " · make " + copies + " copies" : ""),
    ),
  );
  const overview = node("div");
  overview.className = "sheet-overview";
  if (sheet.strips.length <= 3) overview.classList.add("wide-map");
  const map = node("div");
  map.className = "map-window";
  map.tabIndex = 0;
  map.setAttribute("role", "region");
  map.setAttribute("aria-label", "Sheet " + number + " map");
  map.id = "sheet-map-" + number;
  map.append(sheetMap(sheet, number, title));
  const zoom = node("button", "Enlarge map");
  zoom.className = "map-zoom";
  zoom.setAttribute("aria-controls", map.id);
  zoom.setAttribute("aria-expanded", "false");
  zoom.onclick = () => {
    const enlarged = overview.classList.toggle("enlarged");
    zoom.setAttribute("aria-expanded", String(enlarged));
    zoom.textContent = enlarged ? "Fit map" : "Enlarge map";
    map.scrollLeft = 0;
  };
  info.append(zoom);
  const setup = node("div");
  const first = sheet.crossFirst ? "Crosscut" : "Rip",
    next = sheet.crossFirst ? "Rip" : "Crosscut";
  const pair = (a, b) => measure(a) + " × " + measure(b);
  setup.append(
    node(
      "p",
      pair(sheet.rawW, sheet.rawH) +
        " · grain → · " +
        measure(sheet.kerf) +
        " kerf" +
        (units === "in" && inchSteps.includes(sheet.precision)
          ? " · Tape ≈\u00a0nearest\u00a01/" + sheet.precision + "″"
          : ""),
    ),
  );
  let sequence = 0;
  function step(parent, title, size, cuts, text) {
    const block = node("section");
    block.className = "saw-step";
    block.dataset.cuts = cuts;
    block.append(
      node("h4", "Step " + ++sequence + " · " + title),
      typeof size === "string" ? node("strong", size) : size,
      node(
        "p",
        cuts + (cuts === 1 ? " cut" : " cuts") + (text ? " · " + text : ""),
      ),
    );
    parent.append(block);
    return block;
  }
  if (sheet.edgeTrim)
    step(
      setup,
      "Square all four edges",
      "Keep " +
        pair(sheet.rawW - 2 * sheet.edgeTrim, sheet.rawH - 2 * sheet.edgeTrim),
      4,
      "Trim " +
        cutSize(sheet.edgeTrim, sheet.precision) +
        " per edge, including kerf.",
    );
  if (sheet.run < sheet.maxW - EPS)
    step(
      setup,
      next + " the sheet",
      "Keep " +
        (sheet.crossFirst
          ? pair(sheet.maxH, sheet.run)
          : pair(sheet.run, sheet.maxH)),
      1,
      "Measure " +
        cutSize(sheet.run, sheet.precision) +
        " along the " +
        measure(sheet.maxW) +
        " edge.",
    );
  const cuts = passes(sheet.strips.length, sheet.usedH, sheet.maxH);
  step(
    setup,
    cuts ? first + " the strips" : "Use the full sheet width",
    stops(sheet.strips, "ripDim", sheet.precision),
    cuts,
    (sheet.crossFirst ? "Left to right." : "Top to bottom.") +
      (cuts < sheet.strips.length
        ? " Keep the last strip at its remaining width."
        : ""),
  );
  overview.append(setup, map);
  const strips = node("div");
  strips.className = "strip-steps";
  for (const [i, strip] of sheet.strips.entries()) {
    const id = stripId(number, i);
    const cuts = passes(strip.panels.length, strip.usedLen, sheet.run);
    const tail = sheet.run - strip.usedLen - sheet.kerf;
    const note =
      cuts < strip.panels.length
        ? "Keep the last piece at its remaining length."
        : tail > EPS
          ? measure(tail) + " left over."
          : "";
    const block = step(
      strips,
      (cuts ? next : "Label") +
        " strip " +
        id +
        " · " +
        cutSize(strip.ripDim, sheet.precision) +
        " wide",
      stops(strip.panels, "crossDim", sheet.precision),
      cuts,
      note,
    );
    block.append(stripDrawing(sheet, strip, id));
    const length = node(
      "div",
      cuts < strip.panels.length
        ? measure(sheet.run) + " full length"
        : measure(strip.usedLen) + " of " + measure(sheet.run),
    );
    length.className = "strip-length";
    length.title =
      "Length through the last piece, including kerfs between pieces.";
    block.append(length);
    if (
      strip.panels.some(
        (p) =>
          p.crossDim / sheet.run < minLabelFraction ||
          p.crossDim !== strip.panels[0].crossDim,
      )
    ) {
      const order = node("p");
      order.className = "cut-order";
      for (const { item, count } of consecutive(strip.panels, "label"))
        order.append(
          node(
            "span",
            item.label +
              " · " +
              (count > 1 ? count + " × " : "") +
              measure(item.crossDim),
          ),
        );
      block.append(order);
    }
  }
  page.append(info, overview, strips);
  if (sheet.offcuts.length) {
    const leftovers = node("div");
    leftovers.className = "offcut-list";
    leftovers.append(node("strong", "Offcuts"));
    for (const piece of sheet.offcuts) {
      const source = piece.source.replace(/strip (\d+) end/, (_, n) =>
        stripId(number, Number(n) - 1),
      );
      leftovers.append(node("span", source + " · " + pair(piece.w, piece.h)));
    }
    page.append(leftovers);
  }
  return page;
}

export function sheetPlans(
  groups,
  { kerf, edgeTrim },
  partial,
  precision,
  scopeLabel,
) {
  const host = document.getElementById("sheetPlans");
  const buy = document.getElementById("stockSummary");
  const bought = new Set(
    [...buy.querySelectorAll("input:checked")].map((el) => el.value),
  );
  host.replaceChildren();
  buy.replaceChildren();
  function issue(message) {
    const warning = node("p", message);
    warning.className = "err";
    warning.setAttribute("role", "alert");
    buy.append(warning);
    const reminder = warning.cloneNode(true);
    reminder.removeAttribute("role");
    host.append(reminder);
  }
  if (partial)
    return issue(
      scopeLabel
        ? "Sheet layouts unavailable until the selected parts fit."
        : "Sheet layouts unavailable until every cabinet fits.",
    );
  const parts = groups.flat();
  // Bound packing time for large batch jobs by repeating the complete set.
  const copies =
    parts.reduce((n, p) => n + p.qty, 0) * repeats > 2000 ? repeats : 1;
  const byStock = new Map();
  for (const p of parts) {
    const { along: crossDim, across: ripDim } = p;
    if (ripDim > 48 - 2 * edgeTrim + EPS || crossDim > 96 - 2 * edgeTrim + EPS)
      return issue(
        "Sheet layout unavailable. " +
          p.code +
          " · " +
          p.name +
          " (" +
          measure(crossDim) +
          " × " +
          measure(ripDim) +
          ") exceeds the usable sheet along or across the grain. Check dimensions and edge trim.",
      );
    const key = materialKey(p);
    if (!byStock.has(key))
      byStock.set(key, {
        stock: p.t,
        nominal: p.nominal,
        estimate: false,
        uses: new Set(),
        panels: [],
      });
    const batch = byStock.get(key);
    batch.uses.add(
      scopeLabel && p.use === "Doors & faces"
        ? scopeLabel.replace(" only", "")
        : p.use,
    );
    batch.estimate ||= p.estimate;
    const color = p.color;
    for (let n = 0; n < (p.qty * repeats) / copies; n++)
      batch.panels.push({
        ripDim,
        crossDim,
        label: p.code,
        name: p.name,
        color,
      });
  }
  const sheets = [];
  for (const batch of byStock.values()) {
    const { stock, nominal, estimate, panels } = batch;
    const plan = stripPack(panels, 96, 48, kerf, [], edgeTrim);
    if (!plan)
      return issue(
        "No layout fits this stock. Check panel sizes and edge trim.",
      );
    batch.qty = plan.length * copies;
    for (const sheet of plan)
      sheets.push({ ...sheet, stock, nominal, estimate, precision });
  }
  const sheetCount = sheets.length * copies;
  const cutCount = sheets.reduce((n, s) => n + s.cuts, 0) * copies;
  const pieceCount = parts.reduce((n, p) => n + p.qty, 0) * repeats;
  const totals =
    pieceCount +
    (pieceCount === 1 ? " piece · " : " pieces · ") +
    sheetCount +
    (sheetCount === 1 ? " sheet" : " sheets") +
    " · " +
    cutCount +
    " saw cuts";
  const heading = node("div");
  heading.append(
    node("h2", "Sheets to buy"),
    node("small", units === "mm" ? "2438.4 × 1219.2 mm" : "4 × 8 ft"),
  );
  buy.append(node("strong", totals), heading);
  for (const [key, { stock, nominal, estimate, uses, qty }] of byStock) {
    const label = node("label");
    const input = node("input");
    input.type = "checkbox";
    input.value = key + "/" + qty;
    input.checked = bought.has(input.value);
    label.append(input, node("b", qty + " × " + measure(nominal) + " plywood"));
    if (Math.abs(nominal - stock) > EPS)
      label.append(node("small", "Actual " + measure(stock)));
    label.append(node("small", [...uses].join(" · ")));
    if (estimate) {
      const note = node("small", "Verify actual thickness");
      note.className = "stock-warning";
      label.append(note);
    }
    buy.append(label);
  }
  host.append(
    node("h2", "Sheet layouts"),
    node(
      "p",
      (copies > 1
        ? "Repeat these sheets for each of " + copies + " sets. "
        : "") + "Dashed lines mark strips. Cut in order, quantity × length.",
    ),
  );
  const legend = node("div");
  legend.className = "map-key";
  for (const [family, color] of new Map(
    parts.map((p) => [p.family, p.color]),
  )) {
    const item = node(
      "span",
      family === "Doors & faces" && scopeLabel ? scopeLabel : family,
    );
    item.style.setProperty("--part-color", color);
    legend.append(item);
  }
  host.append(legend);
  const references = new Map();
  sheets.forEach((sheet, i) => {
    host.append(sheetPage(sheet, i + 1, sheets.length, copies, scopeLabel));
    for (const { label } of sheet.panels) {
      if (!references.has(label)) references.set(label, new Set());
      references.get(label).add(i + 1);
    }
  });
  return references;
}
