import { leaveReview, refreshReview } from "./review.js";
import {
  finishes,
  finishControls,
  setFinishes,
  showFinishes,
} from "./finishes.js";
import { fittingTandemLengths, fitsTandemWall } from "../src/box-planner.js";
import { checked, readDesign, writeDesign, fileControls } from "./storage.js";
import { drawerStock, projectStock, sheetStock } from "./stock.js";
import {
  inventoryControls,
  lastScrapId,
  restoreScraps,
  scraps,
} from "./inventory.js";
import "../src/register-worker.js";
import {
  hasFace,
  units,
  setUnits,
  markName,
  cabinetFrame,
  panelFit,
  run,
  height,
  depth,
  closedDepth,
  repeats,
  allowance,
  updateSpace,
  setConstruction,
  stock,
  gap,
  band,
  profileHeight,
  profileSpec,
  rowName,
  customEntries,
  measure,
  tape,
  tapePrecision,
  caseSize,
  onMark,
  caseLayout,
  frontLayout,
  slideLayout,
  drawerPlan,
} from "./layout.js";
import {
  assembly,
  frameView,
  miniFront,
  frameDescription,
  cornerView,
  drawSpace,
  allBoxes,
  projectReview,
  projectTicket,
  shopError,
  expandChecklist,
  tapeReference,
} from "./project-view.js";
import {
  EPS,
  MM,
  parseLength,
  inchMarks,
  inchMenu,
  inchSteps,
  sheetSizes,
  nominalThickness,
  formatLength,
  entryLength,
} from "../src/shop-measure.js";

const $ = (id) => document.getElementById(id);
const stages = [
  "Space",
  "Cabinets",
  "Fronts",
  "Drawer boxes",
  "Review",
  "Shop",
];
const slug = (label) =>
  label === "Drawer boxes" ? "boxes" : label.toLowerCase();
const cabinets = ["Door", "Drawers", "Drawers"].map((type) => {
  const count = type === "Door" ? 1 : 3;
  return {
    type,
    count,
    box: {},
    mode: "Golden ratio",

    raw: Array(count).fill(""),
  };
});
const measuredWidths = ["", "", ""];
let reviewMode = "Drawers open",
  previewMode = null,
  previewOpen = false;
let copied = null,
  frameUndo = null,
  depthMode = "case",
  lastProject = null;
const removedCabinets = [];
const spaceValues = ["59 7/8", "23 3/4", "23 1/2", "0", "1"];
const constructionInputs = [
  "caseStock",
  "frontGap",
  "frontBand",
  "frontStock",
  "kerf",
  "edgeTrim",
];
const constructionValues = constructionInputs.map((id) => $(id).value);
let plywood = {};
const projectSheets = () =>
  projectStock(constructionValues[0], constructionValues[3], plywood);
let stage = "space",
  precision = 16,
  widthMode = "Identical widths",
  selected = 1,
  selectedRow = 0;
function currentDesign() {
  const [wall, gap, band, front, kerf, edgeTrim] = constructionValues;
  return {
    name: $("projectName").value,
    units,
    spaceValues,
    cabinets,
    measuredWidths,
    widthMode,
    precision,
    selected,
    selectedRow,
    reviewMode,
    wall,
    plywood,
    finishes,
    gap,
    band,
    front,
    depthMode,
    kerf,
    edgeTrim,
    scraps,
    lastScrapId,
    useScraps: $("useScraps").checked,
    cutScope: $("cutScope").value,
    removed: removedCabinets,
    checked: [...checked],
  };
}
function saveDesign() {
  $("projectMenu").textContent = $("projectName").value.trim() || "Project";
  writeDesign(currentDesign());
}
function restoreDesign(saved) {
  if (!saved) return;
  // Legacy files omitted both drawer thicknesses when the old defaults were
  // used. Keep those cuts, including the quarter-inch bottom, on import.
  plywood = saved.plywood ?? { stock: "45/64", bottomStockNominal: 1 / 4 };
  setFinishes(saved.finishes);
  showFinishes("fronts");
  $("finishPanel").open = false;
  $("stockApplied").replaceChildren();
  $("cutScope").value = saved.cutScope ?? "all";
  restoreScraps(saved);
  cabinets.splice(0, cabinets.length, ...saved.cabinets);
  spaceValues.splice(0, 5, ...saved.spaceValues);
  measuredWidths.splice(0, measuredWidths.length, ...saved.measuredWidths);
  removedCabinets.splice(0, removedCabinets.length, ...(saved.removed ?? []));
  // Older files included fronts in the depth and had an implicit applied
  // back. Resolve those defaults before editing so their cuts stay intact.
  depthMode = saved.depthMode ?? "finished";
  for (const cab of [...cabinets, ...removedCabinets.map(([c]) => c)]) {
    if (saved.depthMode && !cab.frame) continue;
    const frame = (cab.frame ??= {});
    const back = frame.back ?? (saved.depthMode ? "none" : "applied");
    if (back === "applied" || back === "inset") {
      frame.back = "full";
      frame.fit = back;
    }
    if (saved.back && !frame.thickness?.trim()) frame.thickness = saved.back;
  }
  frameUndo = null;
  // Earlier projects used one measured profile across the entire run.
  if (saved.bracketOverride) {
    for (const cab of cabinets)
      if (cab.type === "Drawers") cab.box.profile ??= saved.bracketOverride;
  }
  checked.clear();
  for (const key of saved.checked ?? []) checked.add(key);
  copied = null;
  setUnits(saved.units);
  $("projectName").value = saved.name ?? "";
  precision = saved.precision;
  widthMode = saved.widthMode;
  selected =
    Number.isInteger(saved.selected) && cabinets[saved.selected]
      ? saved.selected
      : 0;
  selectedRow = Number.isInteger(saved.selectedRow)
    ? Math.max(saved.selectedRow, 0)
    : 0;
  reviewMode =
    saved.reviewMode === "Fronts closed" ? "Fronts closed" : "Drawers open";
  constructionValues.splice(
    0,
    constructionInputs.length,
    saved.wall ?? "45/64",
    saved.gap ?? "1/16",
    saved.band ?? "1/16",
    saved.front ?? "",
    saved.kerf ?? "1/8",
    saved.edgeTrim ?? "0",
  );
}
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
};
const set = (id, value) => {
  $(id).textContent = value;
};
function button(parent, name, click) {
  const b = el("button", name);
  b.type = "button";
  b.onclick = click;
  parent.append(b);
  return b;
}
function choices(id, items, callback) {
  for (const name of items)
    button($(id), name, () => {
      callback(name);
      draw();
    });
}
function mark(id, value) {
  for (const b of $(id).children)
    b.setAttribute("aria-pressed", String(b.textContent === value));
}
function fields(id, labels, save) {
  for (const [i, name] of labels.entries()) {
    const dimensional = name.endsWith("(in)");
    const caption = el("span", name);
    if (dimensional) caption.dataset.label = name.slice(0, -4);
    const label = el("label"),
      input = el("input");
    label.append(caption);
    input.maxLength = 48;
    input.autocomplete = "off";
    const field = el("div");
    field.className = "measure-field";
    field.append(label);
    const fraction = el("select");
    if (id !== "spaceFields") {
      input.placeholder = "Auto";
      input.inputMode = "numeric";
      fraction.setAttribute("aria-label", name.slice(0, -5) + " fraction");
      fraction.add(new Option("Fraction", ""));
      for (const text of inchMarks.slice(1))
        fraction.add(new Option(text, text));
      field.append(fraction);
      fraction.onchange = () => {
        if (!input.value.trim() && fraction.value) input.value = "0";
        input.oninput();
      };
    }
    input.oninput = () => {
      const whole = input.value.trim();
      // Pasted mixed measurements replace both fields, including non-tape fractions.
      if (!/^\d+$/.test(whole)) fraction.value = "";
      const value =
        units === "in" && fraction.value
          ? whole + " " + fraction.value
          : input.value;
      save(i, dimensional ? readEntry(value) : value);
      draw();
    };
    if (dimensional)
      input.onblur = () => {
        if (id === "spaceFields")
          input.value = inputLength(readEntry(input.value));
        else
          syncInputs(
            id,
            id === "widthInputs"
              ? measuredWidths
              : customEntries(cabinets[selected]),
          );
      };
    input.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        input.blur();
      }
    };
    label.append(input);
    $(id).append(field);
  }
}
// The native menu shares the text field's edit path, including validation and autosave.
const inchPickers = [];
function addInchPicker(input) {
  const label = input.labels[0];
  const name = input.dataset.stock || label.textContent.split("(")[0].trim();
  const target = input.closest("label") || input;
  const entry = el("div"),
    picker = el("span"),
    select = el("select");
  entry.className = "inch-entry";
  picker.className = "inch-picker";
  picker.title = "Choose a measurement in 1/64″ steps";
  select.setAttribute("aria-label", name + " fraction");
  target.replaceWith(entry);
  entry.append(target, picker);
  picker.append(select);
  select.onchange = () => {
    input.value = select.value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const stock =
    !!input.dataset.stock ||
    ["caseStock", "frontStock", "frameThickness", "boxGroove"].includes(
      input.id,
    );
  inchPickers.push(() => {
    picker.hidden = units !== "in" || input.disabled;
    input.inputMode = units === "in" ? "text" : "decimal";
    if (picker.hidden) return;
    const raw =
      input.value ||
      (input.dataset.estimate === "true"
        ? ""
        : input.dataset.inches || input.placeholder);
    if (select.dataset.raw === raw) return;
    select.dataset.raw = raw;
    const { marks, value } = inchMenu(raw, stock);
    const group = el("optgroup");
    group.label = "Inches · 1/64″ steps";
    for (const mark of marks) {
      const option = new Option(mark ? mark + "″" : "Choose a size", mark);
      option.disabled = !mark || (stock && mark === "0");
      group.append(option);
    }
    select.replaceChildren(group);
    select.value = value;
  });
}
function syncInchPickers() {
  for (const sync of inchPickers) sync();
}
// Keep measurements in inches in storage. Formatted labels never drive calculations.
function readEntry(value) {
  if (units === "in" || !value.trim()) return value.trim();
  const n = parseLength(value, "mm");
  return Number.isFinite(n) ? String(n) : "!mm:" + value;
}
function syncUnits() {
  $("units").value = units;
  for (const field of document.querySelectorAll("input[data-stock]"))
    field.setAttribute("aria-label", field.dataset.stock + " (" + units + ")");
  document
    .querySelectorAll("[data-unit]")
    .forEach((node) => (node.textContent = units));
  document
    .querySelectorAll("[data-label]")
    .forEach(
      (node) => (node.textContent = node.dataset.label + "(" + units + ")"),
    );
  for (const item of $("boxRunner").options)
    if (+item.value) item.textContent = measure(+item.value);
  const steps = units === "mm" ? [0, MM, 2 * MM] : [0, ...inchSteps];
  if (!steps.includes(precision)) steps.push(precision);
  if ($("marks").dataset.values !== steps.join()) {
    $("marks").dataset.values = steps.join();
    $("marks").replaceChildren();
    for (const step of steps)
      button($("marks"), markName(step), () => {
        precision = step;
        draw();
      });
  }
  mark("marks", markName(precision));
}
function inputLength(raw) {
  if (typeof raw === "string" && raw.startsWith("!mm:")) return raw.slice(4);
  const n = typeof raw === "number" ? raw : parseLength(raw, "in");
  return Number.isFinite(n) ? entryLength(n, units, " ") : raw;
}
const sheetFields = [
  "stock",
  "bottomStock",
  "stockNominal",
  "bottomStockNominal",
];
function clearSheetOverrides(box) {
  for (const name of sheetFields) delete box[name];
}
const sheetOverrides = (box) =>
  Object.fromEntries(sheetFields.filter((k) => box[k]).map((k) => [k, box[k]]));

// A purchase label is independent of the caliper reading. Switching to another
// size clears the old reading, while relabeling near-size stock keeps it.
function showSheet(selectId, inputId, sheet, raw, inherit = "") {
  const menu = $(selectId),
    input = $(inputId);
  if (menu.dataset.units !== units) {
    menu.dataset.units = units;
    menu.replaceChildren();
    if (inherit) menu.add(new Option(inherit, ""));
    for (const size of sheetSizes) {
      const label = menu.closest(".stock-grid")
        ? inputLength(size)
        : measure(size);
      menu.add(new Option(label, String(size)));
    }
    menu.add(new Option("Custom", "custom"));
  }
  menu.value = sheetSizes.includes(sheet.nominal)
    ? String(sheet.nominal)
    : "custom";
  menu.dataset.current = menu.value;
  if (input !== document.activeElement)
    input.value = raw ? inputLength(raw) : "";
  input.placeholder =
    !sheet.estimate && Number.isFinite(sheet.actual)
      ? inputLength(sheet.actual)
      : "Enter";
  input.dataset.estimate = String(sheet.estimate);
  input.dataset.inches = String(sheet.actual);
  if (input.hasAttribute("data-stock")) {
    input.setAttribute(
      "aria-invalid",
      String(!(sheet.actual > 0 && sheet.actual <= 3)),
    );
    input.title = sheet.estimate
      ? "Using nominal thickness until measured"
      : !raw
        ? "Inherited thickness"
        : "Measured thickness";
  }
}
function bindSheet(selectId, inputId, get, key, nominalKey, index) {
  const menu = $(selectId),
    input = $(inputId);
  const read = () =>
    index === undefined ? get()[key] : constructionValues[index];
  let selectedNominal;
  input.onfocus = () => {
    selectedNominal = get()[nominalKey];
  };
  function change(actual) {
    if (index === undefined) get()[key] = actual;
    else constructionValues[index] = actual;
    if (inputId === "frameThickness") invalidateFrameUndo("thickness");
    $("stockApplied").replaceChildren();
    draw();
  }
  menu.onchange = () => {
    const owner = get();
    if (menu.value === "custom") {
      input.focus();
      selectedNominal = undefined;
      input.select();
      return;
    }
    const size = Number(menu.value);
    selectedNominal = size || undefined;
    if (size) owner[nominalKey] = size;
    else delete owner[nominalKey];
    const actual = parseLength(read() ?? "", "in");
    if (size && actual > 0 && nominalThickness(actual) === size) change(read());
    else {
      input.value = "";
      change("");
    }
  };
  input.oninput = () => {
    const raw = readEntry(input.value),
      actual = parseLength(raw, "in");
    const owner = get();
    const size =
      document.activeElement === input ? selectedNominal : owner[nominalKey];
    if (size && (!(actual > 0) || nominalThickness(actual) === size))
      owner[nominalKey] = size;
    else delete owner[nominalKey];
    change(raw);
  };
  input.onblur = () => {
    input.value = inputLength(read() || "");
    if (menu.value === "custom") menu.value = menu.dataset.current;
  };
}
function showProjectStock(sheets) {
  showSheet("caseNominal", "caseStock", sheets.wall, constructionValues[0]);
  showSheet(
    "frontNominal",
    "frontStock",
    sheets.front,
    constructionValues[3],
    "Match walls",
  );
  showSheet(
    "defaultDrawerNominal",
    "defaultDrawer",
    sheets.stock,
    plywood.stock,
    "Match walls",
  );
  showSheet(
    "defaultBottomNominal",
    "defaultBottom",
    sheets.bottomStock,
    plywood.bottomStock,
  );
  const frame = cabinets[selected].frame;
  if (frame?.back === "full")
    showSheet(
      "backNominal",
      "frameThickness",
      sheetStock(
        frame.thickness,
        frame.nominal ?? (frame.thickness ? undefined : 1 / 4),
      ),
      frame.thickness,
    );
  const drawers = cabinets
    .filter((c) => c.type === "Drawers")
    .map((c) => drawerStock(c.box, sheets));
  const estimates = Object.entries({
    "cabinet walls": sheets.wall,
    "doors & faces": cabinets.some(hasFace) && sheets.front,
    "drawer walls":
      drawers.some((s) => s.stock === sheets.stock) && sheets.stock,
    "drawer bottoms":
      drawers.some((s) => s.bottomStock === sheets.bottomStock) &&
      sheets.bottomStock,
  })
    .filter(([, s]) => s.estimate)
    .map(([name]) => name);
  set(
    "stockNotice",
    estimates.length
      ? "Using nominal thickness for " +
          estimates.join(", ") +
          ". Measure before cutting."
      : "",
  );
  const custom = cabinets.flatMap((c, i) =>
    c.type === "Drawers" && sheetFields.some((k) => c.box[k]) ? [i + 1] : [],
  );
  set("stockOverrides", "");
  if (custom.length) {
    button(
      $("stockOverrides"),
      "Edit custom stock · " +
        (custom.length === 1 ? "Cabinet " : "Cabinets ") +
        custom.join(", "),
      () => {
        selected = custom[0] - 1;
        selectedRow = 0;
        draw();
        go("boxes");
        $("boxSettings").open = true;
        const box = cabinets[selected].box;
        $(
          box.bottomStock || box.bottomStockNominal ? "boxBottom" : "boxStock",
        ).focus();
      },
    ).className = "box-link";
  }
}
function showDrawerStock(raw, project) {
  const { stock, bottomStock } = drawerStock(raw, project);
  showSheet("boxNominal", "boxStock", stock, raw.stock, "Use project");
  showSheet(
    "boxBottomNominal",
    "boxBottom",
    bottomStock,
    raw.bottomStock,
    "Use project",
  );
  const label = (s) =>
    measure(s.nominal) +
    (s.estimate
      ? " nominal"
      : Math.abs(s.nominal - s.actual) > EPS
        ? " · actual " + measure(s.actual)
        : "");
  set(
    "boxStockSummary",
    "Walls " + label(stock) + "   /   Bottom " + label(bottomStock),
  );
  const local = sheetFields.some((key) => raw[key]);
  $("inheritPlywood").hidden = !local;
  $("sharePlywood").hidden =
    !local || ![stock, bottomStock].every((s) => s.actual > 0 && s.actual <= 3);
  const assumed = stock.estimate || bottomStock.estimate;
  set(
    "boxStockNote",
    (local
      ? "Overrides apply to Cabinet " + (selected + 1) + "."
      : "Using project stock.") +
      (assumed
        ? " Measure the " +
          (stock.estimate && bottomStock.estimate
            ? "walls and bottom"
            : stock.estimate
              ? "walls"
              : "bottom") +
          " before cutting."
        : " Groove width matches the bottom thickness."),
  );
}
function syncInputs(id, values) {
  $(id)
    .querySelectorAll("input")
    .forEach((input, i) => {
      const fraction = input
        .closest(".measure-field")
        .querySelector(":scope > select");
      if (fraction) fraction.hidden = units !== "in";
      if (input === document.activeElement) return;
      const formatted =
        id === "spaceFields" && i === 4 ? values[i] : inputLength(values[i]);
      input.value = formatted;
      if (!fraction) return;
      input.inputMode = units === "in" ? "text" : "decimal";
      if (units !== "in") return;
      const mixed = formatted.match(/^(?:(\d+) )?(\d+\/\d+)$/);
      input.value = mixed ? mixed[1] || "0" : formatted;
      const part = mixed?.[2] || "";
      if (fraction.length > inchMarks.length) fraction.remove(inchMarks.length);
      if (part && !Array.from(fraction.options).some((o) => o.value === part))
        fraction.add(new Option(part, part));
      fraction.value = part;
    });
}
function navigate(name, focus = false) {
  if (!stages.some((s) => slug(s) === name)) name = "space";
  if (stage === "review" && name !== "review") leaveReview();
  stage = name;
  if (lastProject) renderOutput();
  for (const [i, label] of stages.entries()) {
    const id = slug(label);
    $(id).hidden = id !== stage;
    const nav = document.querySelector("nav").children[i];
    if (id === stage) nav.setAttribute("aria-current", "step");
    else nav.removeAttribute("aria-current");
  }
  const i = stages.indexOf(stages.find((n) => slug(n) === stage));
  $("previous").hidden = !i;
  if (i) set("previous", "← " + stages[i - 1]);
  set(
    "advance",
    i === stages.length - 1
      ? "Back to space"
      : "Continue to " + stages[i + 1] + " →",
  );
  updateIssueVisibility();
  if (focus) {
    const heading = $(stage).querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}
function go(name) {
  if (location.hash !== "#" + name) history.pushState(null, "", "#" + name);
  navigate(name, true);
}

function ticket(cab, fronts, cases, facesOnly, build) {
  const pane = $("inspection");
  pane.replaceChildren();
  if (cab.type === "Open") {
    pane.append(
      el(
        "strong",
        "Clear opening · " +
          caseSize(cases.widths[selected] - 2 * stock, precision) +
          " wide",
      ),
      el("p", "No fronts to cut."),
    );
    return;
  }
  const exposed = cab.type === "Drawers" && !hasFace(cab);
  const table = el("table");
  table.className = "ticket-table";
  table.createCaption().textContent = exposed
    ? "Exposed box fronts"
    : cab.type === "Door"
      ? "Door dimensions"
      : (facesOnly ? "Box fit unresolved · " : "") +
        (cab.count === 1
          ? "Drawer front dimensions"
          : cab.count + " drawer fronts");
  const headings = table.createTHead().insertRow();
  for (const name of ["Front", "Finished width", "Finished height"]) {
    const th = el("th", name);
    th.scope = "col";
    headings.append(th);
  }
  const body = table.createTBody();
  fronts.heights.forEach((h, r) => {
    const tr = body.insertRow(),
      label = cab.type === "Door" ? "Door" : rowName(r);
    if (cab.type === "Drawers" && r === selectedRow) tr.className = "focus-row";
    const th = el("th");
    th.scope = "row";
    tr.append(th);
    if (cab.type === "Drawers") {
      const pick = button(th, label, () => {
        selectedRow = r;
        draw();
        $("inspection")
          .querySelectorAll("tbody button")
          [r].focus({ preventScroll: true });
      });
      pick.setAttribute("aria-pressed", String(r === selectedRow));
      pick.setAttribute("aria-label", "Highlight " + label);
    } else th.textContent = label;
    const box = exposed
      ? build?.plan?.schedule.find((item) => item.face.row === r)
      : null;
    tr.insertCell().textContent = exposed
      ? box
        ? tape(box.parts[2][2], precision)
        : "—"
      : tape(fronts.width, precision);
    tr.insertCell().textContent = exposed
      ? box
        ? tape(box.height, precision)
        : "—"
      : cab.mode === "Custom" && cab.raw[r]?.trim()
        ? measure(h)
        : tape(h, precision);
  });
  pane.append(table);
  if (exposed) {
    pane.append(
      el(
        "p",
        build?.error ||
          "The box fronts are visible. Drawer height settings allocate space for each box and slide.",
      ),
    );
    button(pane, "View all drawer boxes →", () => go("boxes")).className =
      "box-link";
    return;
  }
  if (
    units === "in" &&
    precision &&
    !onMark(fronts.width, tapePrecision(precision))
  )
    pane.append(
      el(
        "p",
        "≈ is the nearest tape mark. The Shop checklist gives the fine cut that keeps these gaps.",
      ),
    );
  const info = $("positionInfo");
  info.hidden = false;
  info.append(el("h3", "Cabinet " + (selected + 1) + " · front placement"));
  const note = el(
    "p",
    "Leave " +
      measure(gap) +
      " between adjacent fronts and " +
      caseSize(fronts.edgeGap, precision, true) +
      " at each end of the set.",
  );
  note.className = "note";
  pane.append(note);
  const mount = el("details");
  mount.className = "mount-insets";
  mount.append(
    el("summary", "How to align the fronts"),
    el(
      "p",
      "From the outside edges of Cabinet " +
        (selected + 1) +
        ", leave " +
        caseSize(fronts.leftInset, precision, true) +
        " at the left and " +
        caseSize(fronts.rightInset, precision, true) +
        " at the right. Across adjoining fronts, start " +
        caseSize(fronts.edgeGap, precision, true) +
        " from the left cabinet edge and use a " +
        measure(gap) +
        " shim at each seam.",
    ),
  );
  const insets = el("dl");
  insets.className = "details";
  for (const [title, number] of [
    ["Left inset", fronts.leftInset],
    ["Right inset", fronts.rightInset],
    ["Gap above the first front", gap + fronts.extra],
    ["Gap below the last front", gap],
  ]) {
    const item = el("div");
    item.append(el("dt", title), el("dd", caseSize(number, precision, true)));
    insets.append(item);
  }
  info.append(insets, mount);
  if (cab.type === "Drawers")
    button(pane, "View all drawer boxes →", () => go("boxes")).className =
      "box-link";
}

function diagram(cases, layouts, builds) {
  const columns =
    cases.widths.map((v) => v + "fr").join(" ") +
    (cases.clearance > EPS ? " " + cases.clearance + "fr" : "");
  const caseDiagram = $("caseDiagram"),
    frontDiagram = $("frontDiagram");
  for (const layer of [caseDiagram, frontDiagram]) {
    layer.replaceChildren();
    layer.style.gridTemplateColumns = columns;
    layer.parentElement.querySelector(".bay-tags").style.gridTemplateColumns =
      columns;
  }
  for (const layer of [caseDiagram, frontDiagram]) {
    const tags = layer.parentElement.querySelector(".bay-tags");
    tags.replaceChildren(
      ...cabinets.map((_, i) => el("span", "Cabinet " + (i + 1))),
    );
    const minShare = Math.min(...cases.widths) / run;
    const minWidth = Math.min(cabinets.length * 220, 86 / minShare);
    layer.parentElement.classList.toggle("many-cabinets", minWidth > 0);
    layer.parentElement.style.setProperty(
      "--diagram-width",
      "max(100%," + Math.ceil(minWidth) + "px)",
    );
  }
  const maxRows = Math.max(
    ...cabinets.map((c) => (c.type === "Drawers" ? c.count : 1)),
  );
  frontDiagram.style.minHeight =
    Math.min(650, Math.max(200, maxRows * 32)) + "px";
  cabinets.forEach((cab, i) => {
    const cell = button(caseDiagram, "", () => selectBay(caseDiagram, i));
    cell.className = "bay" + (i === selected ? " is-selected" : "");
    cell.setAttribute("aria-label", "Cabinet " + (i + 1) + " construction");
    cell.setAttribute("aria-pressed", String(i === selected));
    const frame = cases.frames[i];
    cell.dataset.back = frame.back;
    cell.style.setProperty(
      "--rail-height",
      (100 * frame.backWidth) / (height - 2 * stock) + "%",
    );
    cell.append(el("span", caseSize(cases.widths[i], precision)));

    const bay = button(frontDiagram, "", (event) => {
      selected = i;
      const row = event.target.closest("[data-row]");
      selectedRow = row ? Number(row.dataset.row) : 0;
      draw();
      frontDiagram.children[i].focus({ preventScroll: true });
    });
    bay.className =
      "bay " + cab.type.toLowerCase() + (i === selected ? " is-selected" : "");
    bay.setAttribute("aria-label", "Cabinet " + (i + 1) + " · " + cab.type);
    bay.setAttribute("aria-pressed", String(i === selected));
    if (layouts[i].error || builds[i]?.error)
      bay.classList.add("needs-attention");
    if (cab.type !== "Drawers" || !layouts[i].heights) {
      bay.append(el("span", layouts[i].error ? "Check fit" : cab.type));
      return;
    }
    const front = layouts[i],
      tracks = front.heights.map((h) => "minmax(0," + h + "fr)");
    if (front.extra > EPS) {
      const extra = el("span");
      extra.className = "blank";
      bay.append(extra);
      tracks.unshift(front.extra + "fr");
    }
    bay.style.gridTemplateRows = tracks.join(" ");
    front.heights.forEach((h, r) => {
      const line = el("span", rowName(r));
      line.className =
        "drawing-row" +
        (h < 1.8 ? " tiny-row" : h < 3 ? " compact-row" : "") +
        (i === selected && r === selectedRow ? " inspectRow" : "");
      line.dataset.row = r;
      if (hasFace(cab))
        line.append(
          el(
            "small",
            cab.mode === "Custom" && cab.raw[r]?.trim()
              ? measure(h)
              : tape(h, precision),
          ),
        );
      else {
        const row = builds[i]?.plan?.schedule.find(
          (item) => item.face.row === r,
        );
        line.classList.add("exposed-row");
        if (row) {
          const bottom = builds[i].plan.opening.floor + row.seat;
          const zoneBottom =
            height -
            gap -
            front.extra -
            front.heights.slice(0, r + 1).reduce((a, b) => a + b, 0) -
            r * gap;
          const panel = el("span");
          panel.className = "exposed-panel";
          panel.style.bottom = (100 * (bottom - zoneBottom)) / h + "%";
          panel.style.height = (100 * row.height) / h + "%";
          panel.style.width = (100 * row.outer) / cases.widths[i] + "%";
          panel.textContent = rowName(r);
          panel.append(el("small", tape(row.height, precision)));
          line.replaceChildren(panel);
        }
      }
      bay.append(line);
    });
  });
  if (cases.clearance > EPS)
    for (const layer of [caseDiagram, frontDiagram]) {
      const leftover = el("div");
      leftover.className = "blank";
      layer.append(leftover);
    }
  const end =
    cases.clearance > EPS
      ? " · " + caseSize(cases.clearance, precision) + " free at right"
      : " · fills available space";
  set("caseCaption", caseSize(cases.built, precision) + " of cabinets" + end);
  set(
    "frontCaption",
    "Cabinet " +
      (selected + 1) +
      " · " +
      caseSize(cases.widths[selected], precision) +
      " outside width" +
      end,
  );
}

function svg(tag, attrs, text = "") {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.textContent = text;
  return node;
}
function sketch(positions) {
  const art = $("bracketDrawing");
  art.replaceChildren();
  const spacers = positions.slice(1);
  // Give each label a readable lane even when two slide positions are close.
  const tallest = Math.max(...spacers.map((r) => r.spacer), 1);
  const depths = spacers.map((r) =>
    r.spacer <= EPS ? 0 : Math.max(30, (88 * r.spacer) / tallest),
  );
  const rail = 17,
    floor = 22 + rail * positions.length + depths.reduce((a, b) => a + b, 0);
  art.setAttribute("viewBox", "0 0 360 " + (floor + 36));
  art.style.maxHeight = "none";
  const box = (x, y, w, h, fill) =>
    art.append(
      svg("rect", {
        x,
        y,
        width: w,
        height: h,
        fill,
        stroke: "#53655d",
        "stroke-width": 1,
      }),
    );
  const line = (x1, y1, x2, y2) =>
    art.append(
      svg("line", { x1, y1, x2, y2, stroke: "#845729", "stroke-width": 1.4 }),
    );
  const label = (x, y, s, attrs = {}) =>
    art.append(svg("text", { x, y, "font-size": 14, ...attrs }, s));
  box(10, 9, 7, floor - 9, "#d4c7aa");
  box(10, floor, 122, 12, "#d4c7aa");
  let y = floor;
  positions.forEach(({ face, spacer }, i) => {
    if (i) {
      const lowerTop = y;
      y -= depths[i - 1];
      if (spacer > EPS) {
        const mid = (y + lowerTop) / 2;
        box(57, y, 18, depths[i - 1], "#e7c38f");
        line(85, y, 85, lowerTop);
        line(81, y, 89, y);
        line(81, lowerTop, 89, lowerTop);
        line(85, mid, 139, mid);
        label(144, mid + 4, tape(spacer, precision) + " spacer", {
          class: "cut",
          "font-size": 16,
        });
      }
    }
    y -= rail;
    box(17, y, 116, rail, "#727e74");
    label(143, y + 13, face.id + " slide");
  });
  label(143, floor + 15, "Inside floor · " + measure(0), {
    "font-weight": 650,
  });
  art.setAttribute(
    "aria-label",
    [
      positions[0].face.id + " slide on floor",
      ...spacers.map(
        (r) =>
          r.face.id +
          (r.spacer === 0
            ? " slide rests on the slide below"
            : " spacer " + tape(r.spacer, precision)),
      ),
    ].join(". "),
  );
}
function installation(cases, layouts, build) {
  const raw = cabinets[selected].box;
  const bracketOverride = raw.profile ?? null;
  const slide = raw.slide ?? "563F";
  $("slideHeading").hidden = $("shopCabinet").parentElement.hidden =
    !cabinets.some((c) => c.type === "Drawers");
  const target = cabinets[selected].type === "Drawers" ? selected : -1;
  $("slideTicket").hidden = target < 0;
  set(
    "shopContext",
    target < 0
      ? "Cabinet " + (selected + 1) + " has no drawer slides."
      : "Cabinet " +
          (target + 1) +
          " · " +
          cabinets[target].count +
          (cabinets[target].count === 1 ? " drawer" : " drawers") +
          " · Blum TANDEM " +
          slide +
          " · " +
          (build?.plan?.length ? measure(build.plan.length) : "check fit"),
  );
  if (target < 0) {
    $("installSteps").replaceChildren();
    $("bracketDrawing").replaceChildren();
    return;
  }
  const length = runnerLength(raw, cases?.frames[target]);
  const model = profileSpec(slide, length);
  const source = $("profileSpec");
  source.hidden = !model;
  if (model) {
    source.href = model;
    source.textContent = "Blum " + measure(length) + " specification sheet";
  }
  const prof = hardwareHeight(selected);
  const needsMeasurement = !model;
  for (const id of ["bracketH", "boxProfile"]) {
    if (document.activeElement !== $(id))
      $(id).value = inputLength(bracketOverride ?? "");
    $(id).dataset.inches = needsMeasurement ? "" : String(profileHeight);
    $(id).placeholder = needsMeasurement ? "Enter" : tape(profileHeight, 16);
  }
  set(
    "heightSource",
    bracketOverride !== null
      ? "Using the measured profile for this cabinet."
      : needsMeasurement
        ? "Measure this runner’s fixed profile."
        : "Using the Blum specification.",
  );
  const list = $("installSteps");
  list.replaceChildren();
  try {
    if (!cases) throw Error($("spaceError").textContent);
    if (layouts[target].error)
      throw Error(
        "Check the drawer heights in Fronts before laying out slides.",
      );
    if (!Number.isFinite(prof) || prof <= 0)
      throw Error(
        "Enter a positive profile height or use the Blum specification.",
      );
    if (build.error) throw Error(build.error);
    const positions = build.positions;
    sketch(positions);
    $("bracketDrawing").removeAttribute("hidden");
    set(
      "bracketCaption",
      positions.length === 1
        ? "Side view · mount both slides at floor level."
        : "Side view · repeat these spacer lengths on the opposite wall.",
    );
    $("spacerHelp").hidden = positions.length === 1;
    const first = el("li");
    first.append(
      el("strong", "1. " + positions[0].face.id + " slide · " + measure(0)),
      el(
        "small",
        positions.length === 1
          ? "One drawer. Rest the slide on the cabinet floor on both sides. No spacer needed."
          : "Rest its bottom edge on the inside cabinet floor.",
      ),
    );
    list.append(first);
    positions.slice(1).forEach((r, i) => {
      const li = el("li");
      const between = positions[i].face.id + " and " + r.face.id;
      if (r.spacer === 0) {
        li.append(
          el("strong", i + 2 + ". " + r.face.id + " slide · no spacer"),
          el(
            "small",
            "Rest its bottom edge directly on the slide for " +
              positions[i].face.id +
              ".",
          ),
        );
        list.append(li);
        return;
      }
      const betweenMarks =
        units === "in" && !onMark(r.spacer, tapePrecision(precision));
      li.append(
        el(
          "strong",
          i + 2 + ". " + r.face.id + " spacer · " + tape(r.spacer, precision),
        ),
        el(
          "small",
          (betweenMarks
            ? "Calculated length " + measure(r.spacer) + ". "
            : "") +
            "Between " +
            between +
            ". Set the lower edge of the " +
            r.face.id +
            " slide " +
            tape(r.bottom, precision) +
            " above floor.",
        ),
      );
      if (betweenMarks) {
        li.append(
          tapeReference([r.spacer], ["Length"], tapePrecision(precision)),
        );
      }
      list.append(li);
    });
    if (units === "in" && precision && positions.length > 1) {
      const n = el("li");
      n.append(
        el(
          "small",
          "≈ shows the nearest " +
            markName(tapePrecision(precision)) +
            " tape mark. Use the calculated length for exact placement.",
        ),
      );
      list.append(n);
    }
  } catch (e) {
    $("spacerHelp").hidden = true;
    $("bracketDrawing").replaceChildren();
    $("bracketDrawing").setAttribute("hidden", "");
    set("bracketCaption", "Slide layout unavailable.");
    const error = el("li", e.message);
    error.className = "err";
    list.append(error);
  }
}
function runnerLength(box, frame) {
  return box.length === 0
    ? fittingTandemLengths(frame?.clearDepth ?? 0).at(-1)
    : (box.length ?? 18);
}
function hardwareHeight(index) {
  const bracketOverride = cabinets[index].box.profile ?? null;
  return bracketOverride === null
    ? profileHeight
    : parseLength(bracketOverride, "in");
}

function boxSettings(index, cases) {
  const raw = cabinets[index].box;
  const sheets = drawerStock(raw, cases.plywood);
  const length = runnerLength(raw, cases.frames[index]);
  if (
    raw.profile &&
    raw.profileLength &&
    length &&
    raw.profileLength !== length
  )
    throw Error(
      "Auto selected a different runner. Recheck the slide profile height or reset it.",
    );
  function dimension(name, fallback) {
    const value = raw[name];
    if (!value || !value.trim()) return fallback;
    const n = parseLength(value, "in");
    if (!Number.isFinite(n) || (name === "lip" ? n < 0 : n <= 0))
      throw Error(
        "Enter " +
          (name === "lip" ? "zero or a positive" : "a positive") +
          " measurement for " +
          boxLabels[name] +
          ".",
      );
    return n;
  }
  const width = dimension("width", null);
  const joint = raw.joint || "pocket",
    separateFaces = hasFace(cabinets[index]);
  for (const [part, label] of [
    ["stock", "drawer walls"],
    ["bottomStock", "drawer bottoms"],
  ]) {
    const sheet = sheets[part];
    if (!(sheet.actual > 0 && sheet.actual <= 3))
      throw Error(
        "Enter a positive thickness up to " +
          measure(3) +
          " for " +
          label +
          ".",
      );
  }
  return {
    slide: raw.slide ?? "563F",
    profileMeasured: !!raw.profile,
    length: raw.length === undefined ? 18 : raw.length,
    sheets,
    stock: sheets.stock.actual,
    groove: dimension("groove", 1 / 4),
    bottomStock: sheets.bottomStock.actual,
    joint,
    bays: {
      [index]: {
        width,
        separateFaces,
        lip: joint === "rabbet" && !separateFaces ? dimension("lip", 0) : 0,
      },
    },
  };
}

function buildDrawers(index, cases, front) {
  const fit = (spec) =>
    drawerPlan(index, cases, front, precision, hardwareHeight(index), spec);
  let spec;
  try {
    spec = boxSettings(index, cases);
    return fit(spec);
  } catch (error) {
    const result = { error: error.message };
    if (!spec || fitsTandemWall(spec.slide, spec.stock)) return result;
    // Try a compatible wall for visualization only. Neither the project nor
    // the shop planner ever receives a substitute as a production plan.
    const thin = spec.slide === "563H";
    const other = thin ? "563F" : "563H";
    if (fitsTandemWall(other, spec.stock)) result.alternate = other;
    const sheet = [
      thin ? spec.sheets.bottomStock : cases.plywood.wall,
      sheetStock("", thin ? 1 / 2 : 3 / 4),
      sheetStock("", 5 / 8),
    ].find(
      (s) => fitsTandemWall(spec.slide, s.actual) && s.actual > spec.groove,
    );
    if (!sheet) return result;
    try {
      result.proposal = fit({
        ...spec,
        stock: sheet.actual,
        sheets: { ...spec.sheets, stock: sheet },
      }).plan;
      result.proposalNote = measure(sheet.actual) + " walls";
      result.wall = sheet;
    } catch {
      // Other fit constraints can still prevent a valid illustration.
    }
    return result;
  }
}

const boxLabels = {
  width: "clear opening width",
  groove: "bottom groove depth",
  lip: "outside lip",
};
const boxInputs = {
  width: "boxWidth",
  groove: "boxGroove",
  lip: "boxLip",
};

function boxView(cases, layouts, build) {
  const cab = cabinets[selected],
    raw = cab.box;
  const hasDrawers = cab.type === "Drawers";
  if ($("stockApplied").dataset.cabinet !== String(selected))
    $("stockApplied").replaceChildren();
  $("boxStatus").classList.toggle("err", !!build?.error);
  $("boxProfile").setAttribute(
    "aria-invalid",
    String(!!build?.error?.includes("profile height")),
  );
  $("boxSettings").hidden = !hasDrawers || !cases;
  $("boxProposal").hidden = true;
  $("boxStockSummary").hidden = !hasDrawers || !cases;
  $("boxSlide").value = raw.slide ?? "563F";
  $("boxRunner").value = String(raw.length ?? 18);
  set("boxClear", "");
  set("boxMethod", "");
  $("boxHardwareLink").hidden = !hasDrawers;
  function empty(message) {
    allBoxes(null);
    cornerView(null);
    set("boxStatus", message);
    if (cases && !hasDrawers) {
      const next = cabinets.findIndex((c) => c.type === "Drawers");
      if (next >= 0)
        button($("boxStatus"), "View Cabinet " + (next + 1), () =>
          editCabinet(next, "boxes"),
        ).className = "box-link";
    }
    if (hasDrawers && /vertical space|overlap|box height/.test(message))
      button($("boxStatus"), "Adjust drawer heights", () =>
        go("fronts"),
      ).className = "box-link";
    if (hasDrawers && /shorter runner/.test(message) && raw.length !== 0)
      button($("boxStatus"), "Fit longest runner", () => {
        raw.length = 0;
        delete raw.profile;
        draw();
      }).className = "box-link";
  }
  if (!cases) {
    empty($("widthExplanation").textContent);
    return;
  }
  if (!hasDrawers) {
    empty(
      "Cabinet " +
        (selected + 1) +
        (cab.type === "Door" ? " has a door." : " is open.") +
        " Change the layout in Fronts. ",
    );
    return;
  }
  const automatic = cases.widths[selected] - 2 * stock;
  showDrawerStock(raw, cases.plywood);
  if (build?.error?.includes("drawer walls"))
    $("boxStock").setAttribute("aria-invalid", "true");
  const model = raw.slide ?? "563F";
  const range =
    model === "563H"
      ? units === "in"
        ? "15/32″ to 5/8″"
        : "12 to 16 mm"
      : units === "in"
        ? "19/32″ to 3/4″"
        : "15 to 19 mm";
  set(
    "runnerAdvice",
    model +
      " · wall stock " +
      range +
      ". Auto picks the longest runner that fits.",
  );
  const defaults = {
    width: automatic,
    groove: "1/4",
    lip: "0",
  };
  const separate = hasFace(cab);
  $("boxFaceStyle").value = separate ? "separate" : "exposed";
  $("boxLip").disabled = separate;
  $("lipSource").hidden = raw.joint !== "rabbet";
  set(
    "lipSource",
    separate
      ? "Separate faces cover the box fronts. The ends meet flush at a " +
          measure(0) +
          " lip."
      : "The lip is how much of each side end the front or back covers. Measure from the outside face to where the side stops.",
  );
  for (const [key, id] of Object.entries(boxInputs)) {
    $(id).placeholder = inputLength(defaults[key]);
    if (document.activeElement !== $(id))
      $(id).value = inputLength(raw[key] || defaults[key]);
  }
  if (separate) $("boxLip").value = "0";
  cornerView(raw.joint === "rabbet" ? build?.plan : null);
  $("boxJoint").value = raw.joint || "pocket";
  $("boxLipLabel").closest(".inch-entry").hidden = raw.joint !== "rabbet";
  set(
    "boxWidthSource",
    raw.width
      ? "Using your measured opening for Cabinet " +
          (selected + 1) +
          ". Clear the width to use the cabinet calculation."
      : "Opening width comes from the outside cabinet width minus both cabinet walls.",
  );
  if (layouts[selected].error) {
    empty("Check the drawer heights in Fronts before cutting a box.");
    return;
  }
  try {
    if (build.error) throw Error(build.error);
    const { plan } = build;
    allBoxes(plan, precision, selected);
    const row = plan.schedule[0];
    set(
      "boxClear",
      "Clear opening " +
        tape(plan.opening.width, precision) +
        " wide · " +
        tape(row.wallSpace, precision) +
        " for the slide at each side · " +
        tape(plan.opening.depth - plan.length, precision) +
        " behind the wooden box.",
    );
    if (Math.abs(plan.opening.width - automatic) > EPS)
      $("boxClear").append(
        " Measured opening differs from the plan by " +
          caseSize(
            Math.abs(plan.opening.width - automatic),
            cases.precision,
            true,
          ) +
          ". Cabinet cuts still use the planned width.",
      );
    set(
      "boxStatus",
      measure(plan.length) +
        " Blum TANDEM " +
        plan.construction.slide +
        " · " +
        (plan.construction.joint === "rabbet"
          ? "Locking rabbet · " +
            (plan.construction.lip
              ? measure(plan.construction.lip) + " lip at each end"
              : "flush ends (" + measure(0) + " lip)")
          : "Pocket screws"),
    );
    set(
      "boxMethod",
      (cab.mode === "Same height" &&
      plan.heights.some((h) => Math.abs(h - plan.heights[0]) > EPS)
        ? "Equal fronts can cover different box heights. The floor and rails limit the space for the end boxes. "
        : "") +
        (plan.construction.joint === "rabbet"
          ? plan.construction.lip
            ? "The front and back cover each side end by " +
              measure(plan.construction.lip) +
              ". Each side is " +
              measure(plan.schedule[0].parts[0][2]) +
              " long. "
            : "With a " + measure(0) + " lip the sides run the full box depth. "
          : "") +
        (precision && units === "in"
          ? "≈ shows the nearest " +
            markName(tapePrecision(precision)) +
            " tape mark. Shop lists the cutting dimensions."
          : "Shop lists the cutting dimensions for each piece."),
    );
  } catch (error) {
    empty(error.message);
    if (build.proposal || build.alternate) {
      if (build.proposal) {
        const note = $("boxProposal");
        note.hidden = false;
        note.textContent =
          "Fit preview · " +
          model +
          " with " +
          build.proposalNote +
          ". These boxes are excluded from Shop until the fit is confirmed.";
        allBoxes(build.proposal, precision, selected, true);
        button(
          $("boxStatus"),
          "Use " + measure(build.wall.actual) + " walls",
          () => {
            raw.stock = build.wall.estimate ? "" : String(build.wall.actual);
            raw.stockNominal = sheetSizes.includes(build.wall.nominal)
              ? build.wall.nominal
              : undefined;
            $("stockApplied").replaceChildren();
            draw();
            $("boxSettings").open = true;
            $("boxStock").focus();
            $("boxStock").select();
          },
        ).className = "box-link";
      }
      if (build.alternate)
        button($("boxStatus"), "Use " + build.alternate, () => {
          $("boxSlide").value = build.alternate;
          $("boxSlide").dispatchEvent(new Event("change"));
          $("boxSettings").open = true;
          $("boxSlide").focus();
        }).className = "box-link";
    }
  }
}

function editCabinet(i, destination, row = 0) {
  selected = i;
  selectedRow = row;
  draw();
  go(destination);
}
function updateIssueVisibility() {
  const { destination, index } = $("issues").dataset;
  $("issues").hidden =
    !destination ||
    (stage === destination &&
      Number(index) === selected &&
      ["boxes", "space", "fronts"].includes(stage));
}
function reportIssue(message, destination, i = selected) {
  const issues = $("issues");
  issues.dataset.destination = destination;
  issues.dataset.index = String(i);
  updateIssueVisibility();
  issues.textContent =
    (lastProject?.[0] ? "Cabinet " + (i + 1) + " · " : "") + message + " ";
  const link = button(
    issues,
    "Check " + stages.find((n) => slug(n) === destination),
    () => {
      editCabinet(i, destination);
      if (destination === "boxes") {
        $("boxSettings").open = true;
        if (message.includes("profile")) $("boxHardwareLink").open = true;
      }
      if (destination === "shop" && /kerf/.test(message)) $("kerf").focus();
      if (destination === "fronts" && /gap|banding/.test(message))
        document.querySelector("#fronts details").open = true;
    },
  );
  link.className = "box-link";
}
function selectBay(group, i) {
  selected = i;
  selectedRow = 0;
  draw();
  group.children[i]?.focus({ preventScroll: true });
  if (
    group === $("caseDiagram") &&
    $("frameHeading").getBoundingClientRect().top > innerHeight - 96
  )
    $("frameHeading").scrollIntoView({ block: "center" });
}
function boxBays(layouts) {
  const group = $("boxBays");
  group.replaceChildren();
  cabinets.forEach((cab, i) => {
    const bay = button(group, "", () => selectBay(group, i));
    const name = "Cabinet " + (i + 1);
    bay.setAttribute("aria-label", name + " · " + cab.type);
    bay.setAttribute("aria-pressed", String(i === selected));
    const icon = miniFront(cab, layouts[i]?.heights);
    const label = el("span", name);
    label.append(
      el(
        "small",
        cab.type === "Drawers"
          ? cab.count + (cab.count === 1 ? " drawer" : " drawers")
          : cab.type,
      ),
    );
    bay.append(icon, label);
  });
}
const frameOptions = { fit: "backType", top: "topType", coverage: "coverage" };
const frameFields = {
  thickness: "frameThickness",
  setback: "setback",
  backWidth: "backWidth",
  topWidth: "topWidth",
};
for (const [key, id] of Object.entries({ ...frameOptions, ...frameFields })) {
  const input = $(id);
  const isSize = key in frameFields;
  input[isSize ? "oninput" : "onchange"] = () => {
    const frame = (cabinets[selected].frame ??= {});
    frame[key] = isSize ? readEntry(input.value) : input.value;
    invalidateFrameUndo(key);
    draw();
  };
  if (isSize) input.onblur = () => renderConstruction(cabinets[selected]);
}
for (const option of $("backChoices").children) {
  option.onclick = () => {
    const frame = (cabinets[selected].frame ??= {});
    frame.back = option.dataset.back;
    invalidateFrameUndo("back");
    previewMode = null;
    draw();
  };
}
const backKeys = [
  "back",
  "fit",
  "nominal",
  "thickness",
  "coverage",
  "backWidth",
  "setback",
];
const topKeys = ["top", "topWidth"];
function invalidateFrameUndo(key) {
  if (frameUndo?.keys.includes(key) && frameUndo.before.has(selected))
    frameUndo = null;
}
function setFrameFields(i, source, keys) {
  const cab = cabinets[i];
  const frame = (cab.frame ??= {});
  // Missing keys mean automatic sizing. Clear any previous override on the destination.
  for (const key of keys) {
    if (source?.[key] === undefined) delete frame[key];
    else frame[key] = source[key];
  }
  if (!Object.keys(frame).length) delete cab.frame;
}
function copyFrames(indices, keys, trigger) {
  const before = new Map();
  for (const i of indices) {
    before.set(i, { ...cabinets[i].frame });
    setFrameFields(i, cabinets[selected].frame, keys);
  }
  const scope = keys.includes("back")
    ? keys.includes("top")
      ? "Back and top"
      : "Back"
    : "Top";
  const targets =
    indices.length === 1
      ? "Cabinet " + (indices[0] + 1)
      : indices.length + " cabinets";
  frameUndo = { before, keys, trigger };
  $(trigger).after($("frameResult"));
  set("backStatus", scope + " copied to " + targets + ".");
  previewMode = null;
  draw();
  $("undoBack").focus({ preventScroll: true });
}
function otherCabinets() {
  return cabinets.map((_, i) => i).filter((i) => i !== selected);
}
$("applyBack").onclick = () =>
  copyFrames(otherCabinets(), backKeys, "applyBack");
$("undoBack").onclick = () => {
  const { before, keys, trigger } = frameUndo;
  for (const [i, frame] of before) setFrameFields(i, frame, keys);
  frameUndo = null;
  draw();
  $(trigger).focus({ preventScroll: true });
};
const targetInputs = () => [...$("copyTargets").querySelectorAll("input")];
function updateCopy() {
  const targets = targetInputs();
  const count = targets.filter((input) => input.checked).length;
  $("copyAll").checked = count === targets.length;
  $("copyAll").indeterminate = count > 0 && count < targets.length;
  $("confirmCopy").disabled =
    !count || !($("copyFrameBack").checked || $("copyFrameTop").checked);
  set(
    "confirmCopy",
    count
      ? "Copy to " + count + (count === 1 ? " cabinet" : " cabinets")
      : "Copy to selected",
  );
}
$("copyFrame").onclick = () => {
  const { frames, widths } = lastProject[0];
  set("copyTitle", "Copy from Cabinet " + (selected + 1));
  set("sourceBack", frameDescription(frames[selected], "back"));
  set("sourceTop", frameDescription(frames[selected], "top"));
  $("copyFrameBack").checked = $("copyFrameTop").checked = true;
  $("copyTargets").replaceChildren(
    ...otherCabinets().map((i) => {
      const name = "Cabinet " + (i + 1);
      const label = el("label"),
        check = el("input"),
        info = el("span");
      check.type = "checkbox";
      check.value = i;
      check.checked = cabinets.length === 2;
      check.setAttribute("aria-label", name);
      info.append(
        el("strong", name),
        " · " + caseSize(widths[i], precision) + " wide",
        el("small", frameDescription(frames[i])),
      );
      label.append(check, info);
      return label;
    }),
  );
  updateCopy();
  $("copyDialog").showModal();
  $("copyTargets").scrollTop = 0;
};
$("copyAll").onchange = () => {
  for (const input of targetInputs()) input.checked = $("copyAll").checked;
};
$("copyDialog").onchange = updateCopy;
$("cancelCopy").onclick = () => $("copyDialog").close();
$("confirmCopy").onclick = () => {
  const targets = targetInputs()
    .filter((input) => input.checked)
    .map((input) => +input.value);
  const keys = [
    ...($("copyFrameBack").checked ? backKeys : []),
    ...($("copyFrameTop").checked ? topKeys : []),
  ];
  $("copyDialog").close();
  copyFrames(targets, keys, "copyFrame");
};
$("prevFrame").onclick = () => selectFrame(selected - 1);
$("nextFrame").onclick = () => selectFrame(selected + 1);
function selectFrame(i) {
  if (!cabinets[i]) return;
  selected = i;
  selectedRow = 0;
  draw();
  $("frameHeading").focus({ preventScroll: true });
  const cell = $("caseDiagram").children[i];
  if (cell && cell.getBoundingClientRect().bottom > 0)
    cell.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function renderConstruction(cab) {
  $("prevFrame").disabled = selected === 0;
  $("nextFrame").disabled = selected === cabinets.length - 1;
  const frame = cab.frame ?? {};
  set("frameHeading", "Cabinet " + (selected + 1) + " · construction");
  for (const [key, id] of Object.entries(frameOptions))
    $(id).value = frame[key] ?? $(id).options[0].value;
  const back = frame.back ?? "none";
  for (const option of $("backChoices").children)
    option.setAttribute("aria-pressed", String(option.dataset.back === back));
  const rails = back === "rails",
    full = back === "full";
  const recessed = full && panelFit(frame) === "inset";
  if (full) {
    const automatic = panelFit({
      thickness: frame.thickness,
      nominal: frame.nominal,
    });
    $("backType").options[0].text =
      automatic === "inset" ? "Auto · recessed" : "Auto · applied";
  }
  const show = {
    thickness: full,
    setback: recessed,
    backWidth: rails,
    topWidth: frame.top !== "panel",
  };
  $("backFields").hidden = back === "none";
  $("backStockLabel").hidden = !full;
  $("backType").parentElement.hidden = !full;
  $("coverage").parentElement.hidden = !full;
  $("frameActions").hidden = cabinets.length < 2;
  $("applyBack").hidden =
    cabinets.length < 2 || frameUndo?.trigger === "applyBack";
  $("frameResult").hidden = !frameUndo;
  for (const [key, id] of Object.entries(frameFields)) {
    const input = $(id);
    input.closest(".inch-entry").hidden = !show[key];
    if (input !== document.activeElement)
      input.value = inputLength(frame[key] || "");
    input.placeholder = inputLength(
      key === "thickness" ? "1/4" : key === "setback" ? "0" : "4",
    );
  }
  set(
    "frameNote",
    rails
      ? "Two strips of wall stock span the back, one at the top and one at the bottom. The sides and floor stay full depth."
      : !full
        ? "Open all the way through. The sides and floor use the full cabinet depth."
        : recessed
          ? "Recessed between the sides. The floor and top stop at the panel. Measure the recess from the rear edge to the back of the panel."
          : "Applied over the rear edges. The sides, floor and top are shorter by the panel thickness.",
  );
}
const stacked = matchMedia("(max-width: 700px)");
function placePreview() {
  const anchor =
    stage === "cabinets"
      ? stacked.matches
        ? $("frameDrawing").closest(".sheet")
        : $("frameDrawing")
      : $("showPreview");
  if (anchor.nextElementSibling !== $("preview")) anchor.after($("preview"));
}
stacked.addEventListener("change", placePreview);
function preview() {
  const editing = stage !== "shop" && stage !== "review";
  $("showPreview").hidden = !editing || previewOpen;
  $("showPreview").setAttribute("aria-expanded", String(previewOpen));
  $("preview").hidden = !editing || !previewOpen;
  const dock = $("preview").hidden
    ? document.querySelector(".part-pane")
    : $("preview");
  if ($("finishPanel").parentNode !== dock) {
    $("finishPanel").open = false;
    if ($("preview").hidden) dock.prepend($("finishPanel"));
    else dock.append($("finishPanel"));
  }
  if ($("preview").hidden) return;
  // Dock the live view beside the construction controls so it cannot cover Copy or Undo.
  placePreview();
  const mode =
    previewMode ?? (stage === "cabinets" ? "Frames" : "Open drawers");
  mark("previewModes", mode);
  const [cases, items, layouts, builds] = lastProject;
  const canvas = $("previewDrawing");
  canvas.replaceChildren();
  if (cases)
    canvas.append(
      assembly(
        cases,
        items,
        layouts,
        builds,
        mode === "Open drawers",
        mode === "Frames",
      ),
    );
  const invalid = items.some((_, i) => layouts[i]?.error || builds[i]?.error);
  set(
    "previewCaption",
    cases
      ? caseSize(cases.built, precision) +
          " wide · " +
          caseSize(cases.clearance, precision) +
          " free at right" +
          (invalid ? " · Incomplete fit" : "") +
          (mode === "Open drawers"
            ? builds
                .map((b, i) =>
                  b.proposal
                    ? " · Cabinet " +
                      (i + 1) +
                      " preview with " +
                      b.proposalNote
                    : "",
                )
                .join("")
            : "")
      : $("spaceError").textContent,
  );
}
$("showPreview").onclick = () => {
  previewOpen = true;
  preview();
  $("preview").scrollIntoView({ block: "nearest" });
  $("hidePreview").focus({ preventScroll: true });
};
$("hidePreview").onclick = () => {
  previewOpen = false;
  preview();
  $("showPreview").focus({ preventScroll: true });
};
$("movePreview").onclick = () => {
  $("preview").classList.toggle("opposite");
  $("preview").scrollIntoView({ block: "nearest" });
};
document.addEventListener("keydown", (e) => {
  if (
    e.key === "Escape" &&
    !$("preview").hidden &&
    !document.querySelector("dialog[open]")
  )
    if ($("finishPanel").open) $("finishPanel").open = false;
    else $("hidePreview").click();
});
choices(
  "previewModes",
  ["Open drawers", "Closed", "Frames"],
  (mode) => (previewMode = mode),
);
function renderShop() {
  const job = projectTicket(...lastProject);
  displayScraps(job, lastProject[0]?.edgeTrim);
}
function renderOutput() {
  const [cases, items, layouts, builds] = lastProject;
  preview();
  if (stage === "boxes") boxBays(layouts);
  if (stage === "review")
    projectReview(
      cases,
      items,
      layouts,
      builds,
      reviewMode === "Drawers open",
      editCabinet,
      selected,
    );
  if (stage === "shop") renderShop();
  if (!cases) return;
  const issueIndex = items.findIndex((c, i) =>
    stage === "shop"
      ? shopError(c, layouts[i], builds[i])
      : layouts[i].error || builds[i].error,
  );
  if (issueIndex === -1) {
    delete $("issues").dataset.destination;
    updateIssueVisibility();
  } else
    reportIssue(
      layouts[issueIndex].error || builds[issueIndex].error,
      layouts[issueIndex].error ||
        /vertical space|overlap|box height/.test(builds[issueIndex].error)
        ? "fronts"
        : "boxes",
      issueIndex,
    );
  if (stage === "boxes") boxView(cases, layouts, builds[selected]);
  if (stage === "boxes" || stage === "shop")
    installation(cases, layouts, builds[selected]);
  if (stage === "cabinets" || stage === "fronts")
    diagram(cases, layouts, builds);
  if (stage === "fronts") renderFronts(cases, layouts, builds[selected]);
  syncInchPickers();
}
function draw() {
  const cab = cabinets[selected];
  mark("reviewModes", reviewMode);
  mark("depthModes", depthMode === "case" ? "Cabinet body" : "Closed fronts");

  renderCopy();
  renderConstruction(cab);
  $("caseCount").value = String(cabinets.length);
  set("checkUnits", units === "in" ? "View in mm" : "View in inches");
  $("shopCabinet").value = String(selected);

  mark(
    "widthModes",
    widthMode === "Fill the run" ? "Fill the space" : widthMode,
  );

  mark("types", cab.type);
  mark("heightModes", cab.mode);
  $("frontStyle").hidden = cab.type !== "Drawers";
  mark(
    "frontFaceOptions",
    hasFace(cab) ? "Separate faces" : "Exposed box fronts",
  );
  set("cabHeading", "Cabinet " + (selected + 1));
  $("widthInputs").hidden = widthMode !== "Measured";
  syncInputs("widthInputs", measuredWidths);
  $("countField").hidden = cab.type !== "Drawers";
  $("drawerCount").value = String(cab.count);
  selectedRow = Math.min(selectedRow, cab.count - 1);
  saveDesign();
  if ($("heightInputs").children.length !== cab.count) {
    $("heightInputs").replaceChildren();
    fields(
      "heightInputs",
      Array.from({ length: cab.count }, (_, r) => rowName(r) + " (in)"),
      (i, v) => {
        const c = cabinets[selected];
        c.raw[i] = v;
      },
    );
  }
  $("heightSettings").hidden = cab.type !== "Drawers" || cab.count === 1;
  $("customPanel").hidden = cab.mode !== "Custom";
  syncInputs("heightInputs", customEntries(cab));
  syncUnits();
  $("countFit").hidden = true;
  let cases,
    errorCabinet = selected,
    errorStage = "cabinets";
  set("spaceError", "");
  $("copyFrame").disabled = false;
  $("applyBack").disabled = false;
  try {
    syncInputs("spaceFields", spaceValues);
    constructionInputs.forEach((id, i) => {
      if ($(id) !== document.activeElement)
        $(id).value = inputLength(constructionValues[i]);
    });
    if (
      constructionValues.slice(1, 3).some((v) => {
        const n = parseLength(v, "in");
        return !Number.isFinite(n) || n < 0 || n > 1;
      })
    )
      errorStage = "fronts";
    const sheets = projectSheets();
    showProjectStock(sheets);
    setConstruction(
      String(sheets.wall.actual),
      constructionValues[1],
      constructionValues[2],
      String(sheets.front.actual),
    );
    errorStage = "space";
    updateSpace(spaceValues, cabinets.some(hasFace), depthMode);
    set("bodyDepth", measure(depth));
    set(
      "depthNote",
      depth === closedDepth
        ? "There are no added doors or faces. Cabinet depth is " +
            measure(depth) +
            "."
        : depthMode === "case"
          ? "Sides start at the cabinet front. Closed doors and drawer faces bring the total depth to " +
            measure(closedDepth) +
            "."
          : "The depth includes closed doors and drawer faces, leaving " +
            measure(depth) +
            " for the cabinet body.",
    );
    drawSpace();

    document
      .querySelectorAll("[data-runwidth]")
      .forEach((node) => (node.textContent = measure(run) + " available"));
    errorStage = "cabinets";
    cases = caseLayout(widthMode, precision, measuredWidths);
    cases.plywood = sheets;
    cases.kerf = parseLength(constructionValues[4], "in");
    cases.edgeTrim = parseLength(constructionValues[5], "in");
    errorStage = "shop";
    if (
      !(
        Number.isFinite(cases.kerf) &&
        cases.kerf >= 0 &&
        cases.kerf <= 1 &&
        Number.isFinite(cases.edgeTrim) &&
        cases.edgeTrim >= 0 &&
        cases.edgeTrim < 24
      )
    )
      throw Error("Check the saw kerf and edge trim in Shop.");
    errorStage = "cabinets";
    cases.frames = cabinets.map((item, i) => {
      errorCabinet = i;
      try {
        return cabinetFrame(item, cases.widths[i], cases.kerf);
      } catch (e) {
        throw Error("Cabinet " + (i + 1) + " · " + e.message);
      }
    });
  } catch (e) {
    $("applyBack").disabled =
      errorStage === "cabinets" && errorCabinet === selected;
    set("spaceError", e.message);
    set("bracketCaption", e.message);
    set("spaceCaption", "The drawing will update when the measurements fit.");
    $("spaceDrawing").replaceChildren();
    $("spaceDrawing").setAttribute("aria-label", "Check dimensions");
    document
      .querySelectorAll(".bay-tags,[data-runwidth]")
      .forEach((node) => node.replaceChildren());
    set("bodyDepth", "—");
    set("depthNote", "");
    set("freeSpace", "—");
    set("caseTotal", "—");
    lastProject = [null, cabinets, [], []];
    reportIssue(e.message, errorStage, errorCabinet);
    preview();
    boxBays([]);
    $("frameArt").replaceChildren();
    $("frameDetails").replaceChildren();
    $("copyFrame").disabled = true;
    syncInchPickers();
    set("caseOpenings", "");
    set("reviewSize", "");
    projectReview(null, cabinets, [], [], false);
    if (stage === "shop") renderShop();
    set("widthExplanation", e.message);
    set("widthRemainder", "—");
    set("builtWidth", "—");
    for (const id of ["caseDiagram", "frontDiagram"]) $(id).replaceChildren();
    for (const id of ["caseCaption", "frontCaption", "inspection"])
      set(id, e.message);
    set("sizingResult", "");
    $("positionInfo").hidden = true;
    boxView(null, []);
    installation(null, []);
    return;
  }
  const openings = $("caseOpenings");
  openings.replaceChildren();
  const openingRow = (label, number) => {
    const item = el("div");
    item.append(el("dt", label), el("dd", tape(number, precision)));
    openings.append(item);
  };
  const sameWidths = cases.widths.every(
    (w) => Math.abs(w - cases.widths[0]) < EPS,
  );
  if (sameWidths)
    openingRow("Inside width per cabinet", cases.widths[0] - 2 * stock);
  else
    cases.widths.forEach((w, i) =>
      openingRow("Cabinet " + (i + 1) + " inside width", w - 2 * stock),
    );
  openingRow("Clear height", height - 2 * stock);
  const frame = cases.frames[selected];
  openingRow("Side depth", frame.sideDepth);
  openingRow("Floor depth", frame.deckDepth);
  openingRow("Clear depth", frame.clearDepth);
  if (frame.backHeight) openingRow("Back panel height", frame.backHeight);
  if (frame.backWidth)
    openingRow(
      "Opening between back stringers",
      height - 2 * (stock + frame.backWidth),
    );
  frameView(frame, selected);
  const roundingSpace = Math.max(0, cases.clearance - allowance);
  const remainder =
    roundingSpace > EPS
      ? caseSize(roundingSpace, precision) +
        (widthMode === "Measured" ? " unallocated" : " left by rounding")
      : "";
  set(
    "spaceCaption",
    [
      measure(run - allowance) + " available for cabinets",
      allowance > EPS ? measure(allowance) + " reserved at right" : "",
      remainder,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  set("builtWidth", caseSize(cases.built, precision));
  set("freeSpace", caseSize(cases.clearance, precision));
  set(
    "caseTotal",
    repeats === 1
      ? cabinets.length + " in one set"
      : cabinets.length +
          " × " +
          repeats +
          " sets = " +
          cabinets.length * repeats,
  );
  set("widthRemainder", caseSize(cases.clearance, precision));
  let explanation;
  if (widthMode === "Measured")
    explanation =
      (units === "in"
        ? "Enter whole inches and choose a fraction, or paste a size like 14 3/8. "
        : "") +
      "Clear the width for Auto. Auto cabinets share the remaining space.";
  else if (sameWidths) {
    explanation =
      "Build " +
      cabinets.length +
      (cabinets.length === 1 ? " cabinet" : " cabinets") +
      " at " +
      (tapePrecision(precision) === precision
        ? measure(cases.widths[0])
        : formatLength(cases.widths[0], "mm")) +
      " each.";
    if (roundingSpace > EPS) {
      explanation +=
        " " +
        caseSize(roundingSpace, precision) +
        " remains after rounding down.";
      if (
        widthMode === "Identical widths" &&
        roundingSpace * precision >= 1 - EPS
      )
        explanation += " Choose Fill the space to use more width.";
    }
  } else {
    const smallest = Math.min(...cases.widths);
    const wider = cases.widths.flatMap((w, i) =>
      w > smallest + EPS ? [i + 1] : [],
    );
    explanation =
      (wider.length === 1
        ? "Cabinet " + wider[0] + " is "
        : "Cabinets " + wider.join(", ") + " are ") +
      caseSize(Math.max(...cases.widths) - smallest, precision) +
      " wider to fill the space.";
  }
  if (tapePrecision(precision) !== precision)
    explanation +=
      " Sizing stays on " +
      markName(precision) +
      " marks. ≈ shows the nearest 1/64″.";
  set("widthExplanation", explanation);
  const layouts = cabinets.map((c, i) => {
    try {
      return frontLayout(c, i, cases.widths, precision);
    } catch (e) {
      return { error: e.message };
    }
  });
  const builds = cabinets.map((item, i) => {
    if (item.type !== "Drawers" || layouts[i].error) return {};
    return buildDrawers(i, cases, layouts[i]);
  });
  set(
    "reviewSize",
    caseSize(cases.built, precision) +
      " wide × " +
      measure(height) +
      " high × " +
      measure(closedDepth) +
      " deep with fronts closed · " +
      caseSize(cases.clearance, precision) +
      " free at the right · " +
      repeats +
      (repeats === 1 ? " set" : " identical sets"),
  );
  lastProject = [cases, cabinets, layouts, builds, precision];
  renderOutput();
}
function renderFronts(cases, layouts, build) {
  const cab = cabinets[selected];
  const info = $("frontStockInfo");
  info.hidden = cab.type === "Open";
  const applied = hasFace(cab);
  const sheet = applied
    ? cases.plywood.front
    : drawerStock(cab.box, cases.plywood).stock;
  info.textContent =
    (cab.type === "Door"
      ? "Door"
      : applied
        ? "Decorative panel on each drawer box"
        : "Visible box wall") +
    " · " +
    measure(sheet.actual) +
    (sheet.estimate ? " nominal" : " thick");
  button(info, "Edit stock", () => {
    go(applied ? "cabinets" : "boxes");
    if (!applied) $("boxSettings").open = true;
    $(applied ? "frontStock" : "boxStock").focus();
  }).className = "box-link";
  $("positionInfo").hidden = true;
  $("positionInfo").replaceChildren();
  const f = layouts[selected];
  if (f.error) {
    for (const option of $("drawerCount").options)
      option.textContent = option.value;
    set("sizingResult", "");
    set("inspection", f.error);
  } else {
    set(
      "sizingResult",
      cab.mode === "Golden ratio"
        ? "Each front is about 1.618× the height of the one above."
        : cab.mode === "Same height"
          ? f.extra > EPS
            ? "All " +
              cab.count +
              " match. Top gap is " +
              measure(gap + f.extra) +
              " including " +
              measure(f.extra) +
              " left over."
            : "All fronts have the same finished height."
          : "Entered heights stay fixed. Auto rows share the remaining height.",
    );
    if (cab.count > 1 && cab.mode !== "Same height" && f.extra > EPS)
      set(
        "sizingResult",
        $("sizingResult").textContent +
          " Top gap is " +
          measure(gap + f.extra) +
          ".",
      );
    const fits = !build.error;
    if (!fits && cab.type === "Drawers") {
      const alert = $("countFit");
      alert.hidden = false;
      const conflict = /vertical space|overlap|box height/.test(build.error);
      const row = Number(build.error.match(/Drawer (\d+)/)?.[1] ?? 1) - 1;
      alert.textContent = conflict
        ? rowName(row) +
          " has " +
          measure(f.heights[row]) +
          " of front height. The box and slide need more room."
        : build.error;
      if (conflict && cab.mode !== "Same height") {
        try {
          const equal = frontLayout(
            { ...cab, mode: "Same height" },
            selected,
            cases.widths,
            precision,
          );
          slideLayout(
            selected,
            cases,
            equal,
            precision,
            hardwareHeight(selected),
            boxSettings(selected, cases),
          );
          button(
            alert,
            "Use " +
              cab.count +
              " equal heights · " +
              measure(equal.heights[0]),
            () => {
              cab.mode = "Same height";
              draw();
              $("heightModes").querySelector('[aria-pressed="true"]').focus();
            },
          );
        } catch {
          alert.append(" Try fewer drawers or increase the cabinet height.");
        }
      } else if (conflict)
        alert.append(" Try fewer drawers or increase the cabinet height.");
    }
    ticket(cab, f, cases, !fits, build);
  }
}
function renderCopy() {
  const pane = $("copyCab");
  pane.replaceChildren();
  if (selected === 0) return;
  const previous = cabinets[selected - 1];
  const label =
    previous.type === "Drawers"
      ? previous.count + (previous.count === 1 ? " drawer" : " drawers")
      : previous.type;
  const copy = button(pane, "Copy Cabinet " + selected + " · " + label, () => {
    const before = structuredClone(cabinets[selected]),
      clone = structuredClone(previous);
    clone.frame = before.frame;
    if (before.box.width) clone.box.width = before.box.width;
    else delete clone.box.width;
    cabinets[selected] = clone;
    copied = { index: selected, before, after: JSON.stringify(clone) };
    selectedRow = 0;
    draw();
    $("copyCab").querySelector("button").focus();
  });
  copy.className = "copy-layout";
  copy.setAttribute("aria-label", copy.textContent);
  copy.title =
    "Copy the front layout and drawer settings. Keep this cabinet’s construction and measured opening.";
  if (
    copied?.index === selected &&
    JSON.stringify(cabinets[selected]) === copied.after
  ) {
    pane.replaceChildren(el("span", "Copied from Cabinet " + selected + ". "));
    button(pane, "Undo copy", () => {
      cabinets[selected] = copied.before;
      copied = null;
      draw();
      $("copyCab").querySelector("button").focus();
    }).className = "box-link";
  }
}
finishControls(() => {
  if (stage === "review") refreshReview();
  saveDesign();
});
const displayScraps = inventoryControls(() => {
  saveDesign();
  renderShop();
}, syncInchPickers);
const initial = structuredClone(currentDesign());
function startingDesign() {
  const saved = readDesign();
  const url = new URL(location.href);
  if (url.pathname.endsWith("/index.html")) {
    url.pathname = url.pathname.slice(0, -"index.html".length);
    history.replaceState(null, "", url);
  }
  if (url.searchParams.get("example") !== "offcuts") return saved;
  // Consume this existing example link once, so reloads keep subsequent edits.
  url.searchParams.delete("example");
  url.hash ||= "shop";
  history.replaceState(null, "", url);
  if (
    saved &&
    !confirm(
      "Load the two-set offcut example? This replaces your open design, offcuts and cut progress.",
    )
  )
    return saved;
  const job = structuredClone(initial);
  job.name = "Two cabinet sets";
  job.spaceValues[4] = "2";
  job.cutScope = "drawers";
  job.edgeTrim = "1/8";
  job.scraps = [43, 47].map((h, i) => ({
    id: i + 1,
    w: 48,
    h,
    t: 45 / 64,
    nominal: 3 / 4,
  }));
  job.finishes = { fronts: "#cbb69f", drawers: "Birch", cabinets: "Maple" };
  for (const cabinet of job.cabinets) {
    cabinet.frame = {
      back: "rails",
      backWidth: "4",
      top: "rails",
      topWidth: "4",
    };
    if (cabinet.type === "Drawers") cabinet.box.groove = "5/16";
  }
  return job;
}
restoreDesign(startingDesign());
$("units").onchange = () => {
  if (document.activeElement instanceof HTMLInputElement)
    document.activeElement.blur();
  setUnits($("units").value);
  draw();
};
$("projectName").oninput = saveDesign;
$("files").onclose = () => {
  if (stage === "shop") renderShop();
};
fileControls(
  currentDesign,
  (saved) => {
    restoreDesign(saved);
    syncCabinetControls();
    $("cutChecklist").replaceChildren();
    $("stockSummary").replaceChildren();
    draw();
    go("space");
  },
  initial,
);
$("cutChecklist").addEventListener("change", saveDesign);
$("cutScope").onchange = () => {
  saveDesign();
  renderOutput();
};
$("previous").onclick = () =>
  go(slug(stages[stages.map(slug).indexOf(stage) - 1]));

fields(
  "spaceFields",
  [
    "Clear width (in)",
    "Clear height (in)",
    "Usable depth (in)",
    "Side allowance at right (in)",
    "Identical sets",
  ],
  (i, value) => {
    spaceValues[i] = value;
  },
);
syncInputs("spaceFields", spaceValues);
choices("depthModes", ["Cabinet body", "Closed fronts"], (name) => {
  depthMode = name === "Cabinet body" ? "case" : "finished";
});
$("editDepth").onclick = () => {
  go("space");
  $("spaceFields").querySelectorAll("input")[2].focus();
};
choices("reviewModes", ["Drawers open", "Fronts closed"], (name) => {
  reviewMode = name;
});
constructionInputs.forEach((id, i) => {
  if ($(id).hasAttribute("data-stock")) return;
  $(id).oninput = (event) => {
    constructionValues[i] = readEntry(event.target.value);
    draw();
  };
  $(id).onblur = () => {
    $(id).value = inputLength(constructionValues[i]);
  };
});
for (const [jump, id] of [
  ["jumpSheets", "sheetPlans"],
  ["jumpList", "cutListHeading"],
  ["jumpCuts", "checklistHeading"],
  ["jumpSlides", "slideHeading"],
]) {
  $(jump).onclick = () => {
    const target = $(id);
    target.tabIndex = -1;
    target.focus();
    target.scrollIntoView();
  };
}
for (const choice of $("listViews").children) {
  choice.onclick = () => {
    for (const item of $("listViews").children) {
      item.setAttribute("aria-pressed", String(item === choice));
      $(item.getAttribute("aria-controls")).hidden = item !== choice;
    }
  };
}
$("checkUnits").onclick = () => {
  setUnits(units === "in" ? "mm" : "in");
  draw();
  $("finalCuts").scrollIntoView();
};
$("toggleGroups").onclick = () => {
  const groups = [...$("cutChecklist").children];
  const expand = groups.some((g) => !g.open);
  for (const g of groups) g.open = expand;
};
$("cutChecklist").addEventListener(
  "toggle",
  () => {
    set(
      "toggleGroups",
      $("cutChecklist").querySelector(".cut-group:not([open])")
        ? "Expand all cabinets"
        : "Collapse all cabinets",
    );
  },
  true,
);
for (const id of ["printCuts", "printChecklist"]) {
  $(id).onclick = () => {
    $("finalCuts").classList.toggle("checklist-only", id === "printChecklist");
    window.print();
  };
}
stages.forEach((name) => {
  const tab = button(document.querySelector("nav"), name, () => go(slug(name)));
  if (name === "Drawer boxes") {
    tab.setAttribute("aria-label", name);
    const full = el("span", name),
      compact = el("span", "Boxes");
    full.className = "tab-full";
    compact.className = "tab-compact";
    tab.replaceChildren(full, compact);
  }
});
choices(
  "widthModes",
  ["Identical widths", "Fill the space", "Measured"],
  (v) => {
    widthMode = v === "Fill the space" ? "Fill the run" : v;
  },
);
choices("types", ["Door", "Open", "Drawers"], (v) => {
  cabinets[selected].type = v;
});
function setFaceStyle(separate) {
  const cab = cabinets[selected];
  if (hasFace(cab) === separate) return;
  // Files predating the face setting can have an unused lip with no exposed ends.
  if (cab.separateFaces === undefined) delete cab.box.lip;
  cab.separateFaces = separate;
}
choices("frontFaceOptions", ["Separate faces", "Exposed box fronts"], (v) =>
  setFaceStyle(v === "Separate faces"),
);
$("boxFaceStyle").onchange = (e) => {
  setFaceStyle(e.target.value === "separate");
  draw();
};
choices("heightModes", ["Golden ratio", "Same height", "Custom"], (v) => {
  const cab = cabinets[selected];
  if (v === "Custom" && !cab.initialized && lastProject?.[0]) {
    try {
      const cases = caseLayout(widthMode, precision, measuredWidths);
      const { heights } = frontLayout(cab, selected, cases.widths, precision);
      cab.raw = heights.map((h, i) =>
        i === heights.length - 1 ? "" : String(h),
      );
      cab.initialized = true;
    } catch {
      /* Leave the inputs on Auto until the cabinet dimensions are valid. */
    }
  }
  cab.mode = v;
});
function syncCabinetControls() {
  $("widthInputs").replaceChildren();
  fields(
    "widthInputs",
    cabinets.map((_, i) => "Cabinet " + (i + 1) + " (in)"),
    (i, v) => {
      measuredWidths[i] = v;
    },
  );
  {
    const picker = $("shopCabinet");
    picker.replaceChildren(
      ...cabinets.map((_, i) => new Option("Cabinet " + (i + 1), String(i))),
    );
  }
}
syncCabinetControls();
for (let n = 1; n <= 50; n++)
  $("caseCount").add(new Option(String(n), String(n)));
$("caseCount").onchange = (e) => {
  const n = Number(e.target.value);
  while (cabinets.length > n)
    removedCabinets.push([cabinets.pop(), measuredWidths.pop()]);
  while (cabinets.length < n) {
    const [cab, w] = removedCabinets.pop() ?? [
      {
        type: "Open",
        count: 1,
        mode: "Golden ratio",

        raw: [""],
        box: {},
      },
      "",
    ];
    cabinets.push(cab);
    measuredWidths.push(w);
  }
  selected = Math.min(selected, n - 1);
  frameUndo = null;
  copied = null;
  syncCabinetControls();
  draw();
};
for (let n = 1; n <= 20; n++)
  $("drawerCount").add(new Option(String(n), String(n)));
$("drawerCount").onchange = () => {
  const cab = cabinets[selected];
  cab.count = Number($("drawerCount").value);
  while (cab.raw.length < cab.count) cab.raw.push("");
  draw();
};
$("bracketH").oninput = (e) => {
  const box = cabinets[selected].box;
  box.profile = readEntry(e.target.value) || null;
  box.profileLength = box.profile
    ? runnerLength(box, lastProject?.[0]?.frames[selected])
    : undefined;
  draw();
};
function refreshMeasurement(event) {
  const input = event.target;
  if (input.value.trim()) input.value = inputLength(readEntry(input.value));
}
$("bracketH").onblur = refreshMeasurement;
$("boxProfile").oninput = $("bracketH").oninput;
$("boxProfile").onblur = refreshMeasurement;
$("resetBoxProfile").onclick = $("resetBracket").onclick = () => {
  delete cabinets[selected].box.profile;
  draw();
};
$("advance").onclick = () =>
  go(slug(stages[(stages.map(slug).indexOf(stage) + 1) % stages.length]));
window.addEventListener("hashchange", () =>
  navigate(location.hash.slice(1), true),
);

$("shopCabinet").onchange = (e) => {
  selected = Number(e.target.value);
  selectedRow = 0;
  draw();
};
$("boxRunner").onchange = (e) => {
  cabinets[selected].box.length = Number(e.target.value);
  delete cabinets[selected].box.profile;
  draw();
};
$("boxSlide").onchange = (e) => {
  cabinets[selected].box.slide = e.target.value;
  delete cabinets[selected].box.profile;
  draw();
};
for (const [key, id] of Object.entries(boxInputs)) {
  $(id).oninput = (e) => {
    cabinets[selected].box[key] = readEntry(e.target.value);
    draw();
  };
  $(id).onblur = refreshMeasurement;
}
$("boxJoint").onchange = (e) => {
  cabinets[selected].box.joint = e.target.value;
  draw();
};
$("resetBox").onclick = () => {
  cabinets[selected].box = {};
  $("stockApplied").replaceChildren();
  draw();
};
bindSheet("caseNominal", "caseStock", () => plywood, "wall", "wallNominal", 0);
bindSheet(
  "frontNominal",
  "frontStock",
  () => plywood,
  "front",
  "frontNominal",
  3,
);
bindSheet(
  "defaultDrawerNominal",
  "defaultDrawer",
  () => plywood,
  "stock",
  "stockNominal",
);
bindSheet(
  "defaultBottomNominal",
  "defaultBottom",
  () => plywood,
  "bottomStock",
  "bottomStockNominal",
);
bindSheet(
  "boxNominal",
  "boxStock",
  () => cabinets[selected].box,
  "stock",
  "stockNominal",
);
bindSheet(
  "boxBottomNominal",
  "boxBottom",
  () => cabinets[selected].box,
  "bottomStock",
  "bottomStockNominal",
);
bindSheet(
  "backNominal",
  "frameThickness",
  () => (cabinets[selected].frame ??= {}),
  "thickness",
  "nominal",
);
$("boxStockSummary").onclick = () => {
  $("boxSettings").open = true;
  $("boxBottom").focus();
};
$("editPlywood").onclick = $("editShopStock").onclick = () => {
  const scope = stage === "shop" ? $("cutScope").value : "boxes";
  go("cabinets");
  const field =
    scope === "cabinets"
      ? "caseStock"
      : scope === "drawers" || scope === "fronts"
        ? "frontStock"
        : "defaultBottom";
  $(field).focus({ preventScroll: true });
  $("projectStock").scrollIntoView({ block: "center" });
};
$("inheritPlywood").onclick = () => {
  clearSheetOverrides(cabinets[selected].box);
  $("stockApplied").replaceChildren();
  draw();
};
$("sharePlywood").onclick = () => {
  const before = sheetOverrides(plywood);
  const boxes = cabinets.filter((c) => c.type === "Drawers").map((c) => c.box);
  const overrides = boxes.map(sheetOverrides);
  const source = cabinets[selected].box;
  for (const key of ["stock", "bottomStock"]) {
    const label = key + "Nominal";
    if (source[key] || source[label]) {
      plywood[key] = source[key] || "";
      plywood[label] = source[label];
    }
  }
  boxes.forEach(clearSheetOverrides);
  const status = $("stockApplied");
  status.dataset.cabinet = selected;
  status.textContent = "Project stock updated. ";
  const undo = button(status, "Undo", () => {
    clearSheetOverrides(plywood);
    Object.assign(plywood, before);
    boxes.forEach((box, i) => Object.assign(box, overrides[i]));
    status.replaceChildren();
    draw();
    $("sharePlywood").focus();
  });
  undo.className = "box-link";
  draw();
  undo.focus();
};
for (const input of document.querySelectorAll(
  "input:not([type]):not([maxlength])",
))
  input.maxLength = 48;
for (const input of document.querySelectorAll(
  "#spaceFields [data-label] + input, .box-fields input, input[data-stock], #boxProfile, #bracketH, #scrapAlong, #scrapAcross",
))
  addInchPicker(input);
draw();
navigate(location.hash.slice(1));
let openBeforePrint = [];
window.addEventListener("beforeprint", () => {
  if (stage !== "shop") renderShop();
  expandChecklist();
  openBeforePrint = Array.from(
    document.querySelectorAll("#cutChecklist details:not([open])"),
  );
  openBeforePrint.forEach((section) => {
    section.open = true;
  });
});
window.addEventListener("afterprint", () => {
  $("finalCuts").classList.remove("checklist-only");
  openBeforePrint.forEach((section) => {
    section.open = false;
  });
  openBeforePrint = [];
});
