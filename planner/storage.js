import { increments } from "./layout.js";
import { slideLengths } from "../src/box-planner.js";
import { validLabel, validScraps } from "./stock.js";
import { validFinishes } from "./finishes.js";

const key = "cutit-cabinet-design-v1";
const legacyChecks = "cutit-cabinet-design-checked-v1";
const $ = (id) => document.getElementById(id);
let previous,
  blocked = false,
  damaged = false;
export const checked = new Set();

const string = (v) => typeof v === "string" && v.length <= 256;
const entries = (array, max) =>
  Array.isArray(array) && array.length <= max && array.every(string);
function validCabinet(c) {
  const box = c?.box;
  return (
    c &&
    ["Door", "Drawers", "Open"].includes(c.type) &&
    Number.isInteger(c.count) &&
    c.count >= 1 &&
    c.count <= 20 &&
    ["Golden ratio", "Same height", "Custom"].includes(c.mode) &&
    entries(c.raw, 20) &&
    c.raw.length >= c.count &&
    [c.autoBottom, c.initialized, c.separateFaces].every(
      (v) => v === undefined || typeof v === "boolean",
    ) &&
    (c.frame === undefined ||
      (c.frame &&
        typeof c.frame === "object" &&
        !Array.isArray(c.frame) &&
        validLabel(c.frame.nominal) &&
        [undefined, "applied", "inset", "rails", "none", "full"].includes(
          c.frame.back,
        ) &&
        [undefined, "auto", "applied", "inset"].includes(c.frame.fit) &&
        [undefined, "rails", "panel"].includes(c.frame.top) &&
        [undefined, "short", "full"].includes(c.frame.coverage) &&
        ["thickness", "setback", "topWidth", "backWidth"].every(
          (k) => c.frame[k] === undefined || string(c.frame[k]),
        ))) &&
    box &&
    typeof box === "object" &&
    !Array.isArray(box) &&
    validLabel(box.stockNominal) &&
    validLabel(box.bottomStockNominal) &&
    [undefined, "563F", "563H"].includes(box.slide) &&
    [undefined, "pocket", "rabbet"].includes(box.joint) &&
    [undefined, 0, ...slideLengths].includes(box.length) &&
    [undefined, ...slideLengths].includes(box.profileLength) &&
    [
      box.width,
      box.stock,
      box.bottomStock,
      box.groove,
      box.lip,
      box.profile,
    ].every((v) => v == null || string(v))
  );
}
export function validate(saved) {
  if (
    !(
      saved &&
      increments.includes(saved.precision) &&
      ["Identical widths", "Fill the run", "Measured"].includes(
        saved.widthMode,
      ) &&
      entries(saved.spaceValues, 5) &&
      saved.spaceValues.length === 5 &&
      Array.isArray(saved.cabinets) &&
      saved.cabinets.length >= 1 &&
      saved.cabinets.length <= 50 &&
      saved.cabinets.every(validCabinet) &&
      validFinishes(saved.finishes) &&
      [undefined, "all", "cabinets", "boxes", "drawers", "fronts"].includes(
        saved.cutScope,
      ) &&
      (saved.useScraps === undefined || typeof saved.useScraps === "boolean") &&
      (saved.scraps === undefined || validScraps(saved.scraps)) &&
      (saved.lastScrapId === undefined ||
        (Number.isSafeInteger(saved.lastScrapId) && saved.lastScrapId >= 0)) &&
      entries(saved.measuredWidths, 50) &&
      saved.measuredWidths.length === saved.cabinets.length &&
      (saved.plywood === undefined ||
        (saved.plywood &&
          typeof saved.plywood === "object" &&
          !Array.isArray(saved.plywood) &&
          [
            "wallNominal",
            "frontNominal",
            "stockNominal",
            "bottomStockNominal",
          ].every((k) => validLabel(saved.plywood[k])) &&
          ["stock", "bottomStock"].every(
            (k) => saved.plywood[k] === undefined || string(saved.plywood[k]),
          ))) &&
      [
        saved.name,
        saved.wall,
        saved.gap,
        saved.band,
        saved.front,
        saved.back,
        saved.kerf,
        saved.edgeTrim,
        saved.bracketOverride,
      ].every((v) => v == null || string(v)) &&
      [undefined, "in", "mm"].includes(saved.units) &&
      [undefined, "case", "finished"].includes(saved.depthMode) &&
      (saved.checked === undefined || entries(saved.checked, 150000)) &&
      (saved.removed === undefined ||
        (Array.isArray(saved.removed) &&
          saved.removed.length + saved.cabinets.length <= 50 &&
          saved.removed.every(
            (pair) =>
              Array.isArray(pair) && validCabinet(pair[0]) && string(pair[1]),
          )))
    )
  ) {
    throw Error("This project is damaged or uses an unsupported format.");
  }
  return saved;
}
function warn(message) {
  $("saveStatus").textContent = "Unsaved";
  $("storageWarning").hidden = false;
  $("storageWarning").textContent =
    message + " Download a project copy to keep your edits.";
}
function conflict() {
  blocked = true;
  damaged = false;
  warn("Another tab changed this project. Reload to use that version.");
}
window.addEventListener("storage", (event) => {
  if ((event.key === key || event.key === null) && event.newValue !== previous)
    conflict();
});
export function readDesign() {
  try {
    previous = localStorage.getItem(key);
    if (previous === null) return null;
    const saved = JSON.parse(previous);
    if (saved.checked === undefined)
      saved.checked = JSON.parse(localStorage.getItem(legacyChecks) ?? "[]");
    return validate(saved);
  } catch {
    blocked = true;
    damaged = typeof previous === "string";
    warn(
      "Saved data could not be loaded. The starting layout is shown and prior data was left untouched.",
    );
    return null;
  }
}
export function writeDesign(project) {
  if (blocked) return;
  try {
    const data = JSON.stringify(project);
    validate(project);
    if (data === previous) {
      $("storageWarning").hidden = true;
      $("saveStatus").textContent = "Saved on this device";
      return;
    }
    if (localStorage.getItem(key) !== previous) return conflict();
    localStorage.setItem(key, data);
    previous = data;
    $("saveStatus").textContent = "Saved on this device";
    $("storageWarning").hidden = true;
  } catch {
    warn("Device storage is unavailable or full.");
  }
}

export function fileControls(current, replace, initial) {
  const dialog = $("files"),
    file = $("fileInput");
  $("projectMenu").onclick = () => {
    $("fileError").textContent = "";
    dialog.showModal();
  };
  $("exportDesign").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(current(), null, 2)], {
        type: "application/json",
      }),
    );
    link.download = (current().name.trim() || "CutIt") + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  function open(project) {
    if (blocked && !damaged) {
      $("fileError").textContent =
        "Save a copy of your edits and reload before switching projects.";
      return;
    }
    if (
      !confirm(
        "Replace this design, its offcuts and cut progress? Download a copy first if you want to keep them.",
      )
    )
      return;
    if (damaged) {
      try {
        if (localStorage.getItem(key) !== previous) {
          conflict();
          dialog.close();
          return;
        }
        localStorage.setItem(key + "-recovery-" + Date.now(), previous);
        damaged = blocked = false;
      } catch {
        $("fileError").textContent =
          "Could not back up the unreadable project. Its data is unchanged.";
        return;
      }
    }
    dialog.close();
    replace(project);
  }
  $("newDesign").onclick = () => open(structuredClone(initial));
  $("importDesign").onclick = () => file.click();
  file.onchange = async () => {
    const input = file.files[0];
    if (!input) return;
    file.value = "";
    try {
      if (input.size > 32 * 1024 * 1024) throw Error();
      open(validate(JSON.parse(await input.text())));
    } catch {
      $("fileError").textContent =
        "Choose a valid CutIt cabinet project (.json).";
    }
  };
}
