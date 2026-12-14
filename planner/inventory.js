import { EPS, entryLength, parseLength } from "../src/shop-measure.js";
import { measure, units } from "./layout.js";
import { fitsScrap, materialKey, maxScraps } from "./stock.js";

const $ = (id) => document.getElementById(id);
export const scraps = [];
export let lastScrapId = 0;
const sizeFields = ["scrapAlong", "scrapAcross"];
const sizes = new Map();

export function restoreScraps(saved) {
  scraps.splice(0, scraps.length, ...(saved.scraps ?? []));
  lastScrapId = Math.max(saved.lastScrapId ?? 0, ...scraps.map((s) => s.id));
  sizes.clear();
  $("addScrap").reset();
  $("scrapError").textContent = "";
  $("useScraps").checked = saved.useScraps ?? true;
  $("scrapInventory").open = scraps.length > 0;
}

function stockLabel({ t, nominal }) {
  return (
    measure(t) +
    (Math.abs(t - nominal) > EPS ? " · " + measure(nominal) + " nominal" : "")
  );
}

function row(piece, status, change) {
  const item = document.createElement("li");
  const tag = document.createElement("b");
  tag.textContent = "S" + piece.id;
  const thickness = document.createElement("small");
  thickness.textContent =
    stockLabel(piece) + (piece.squared ? " · square" : "");
  const state = document.createElement("span");
  state.textContent = status;
  item.append(
    tag,
    measure(piece.w) + " × " + measure(piece.h),
    thickness,
    state,
  );
  if (!piece.reserved && !piece.planned) {
    const button = document.createElement("button");
    button.className = "box-link";
    button.textContent = "Remove";
    button.setAttribute("aria-label", "Remove · S" + piece.id);
    button.onclick = () => {
      scraps.splice(scraps.indexOf(piece), 1);
      change();
      $("scrapInventory")
        .querySelector("summary")
        .focus({ preventScroll: true });
    };
    item.append(button);
  }
  return item;
}

// Keep one forecast. A new sheet number or a change of scope cannot create
// a second copy of an expected leftover. Coordinates already follow the grain.
function leftovers(sheets) {
  const result = [];
  for (const {
    stock: t,
    nominal,
    scrapId: parent,
    offcuts,
    copies,
  } of sheets) {
    for (const { w, h } of offcuts) {
      if (w < 2 || h < 2) continue;
      for (let i = 0; i < copies; i++) {
        result.push({ w, h, t, nominal, parent, planned: true, squared: true });
        if (result.length > maxScraps) return result;
      }
    }
  }
  return result;
}

export function inventoryControls(refresh, syncPickers) {
  const form = $("addScrap");
  const message = $("scrapError");
  const toggle = $("useScraps");
  const menu = $("scrapStock");
  const stock = new Map();
  function change() {
    message.textContent = "";
    refresh();
  }
  function add(pieces, used) {
    if (!Number.isSafeInteger(lastScrapId + pieces.length)) {
      message.textContent = "This project has no offcut numbers left.";
      return;
    }
    if (used) {
      for (const s of scraps) if (used.has(s.id)) s.reserved = true;
    } else toggle.checked = true;
    for (const piece of pieces) scraps.push({ ...piece, id: ++lastScrapId });
    change();
    return true;
  }
  toggle.onchange = change;
  $("discardOffcuts").onclick = () => {
    const keep = scraps.filter((s) => !s.planned);
    for (const s of keep) delete s.reserved;
    scraps.splice(0, scraps.length, ...keep);
    change();
  };
  $("useOffcuts").onclick = () => {
    if (
      !confirm(
        "Finished all cuts in the saved plan? " +
          $("stockChange").textContent +
          " This updates inventory and recalculates the layout. Checked cuts stay checked.",
      )
    )
      return;
    const keep = scraps.filter((s) => !s.reserved);
    for (const s of keep) {
      delete s.planned;
      delete s.parent;
    }
    scraps.splice(0, scraps.length, ...keep);
    toggle.checked = true;
    change();
  };
  form.oninput = ({ target }) => {
    message.textContent = "";
    if (sizeFields.includes(target.id)) {
      sizes.set(target.id, parseLength(target.value, units));
      syncPickers();
    }
  };
  form.onsubmit = (event) => {
    event.preventDefault();
    const part = stock.get(menu.value);
    if (!part) return;
    const qty = $("scrapQty").valueAsNumber;
    const dimensions = sizeFields.map((id) => sizes.get(id));
    const invalid = dimensions.findIndex((v) => !(v > 0 && v <= 1000));
    if (invalid >= 0) {
      message.textContent =
        "Enter both dimensions above zero and up to " + measure(1000) + ".";
      $(sizeFields[invalid]).focus();
      return;
    }
    if (!Number.isInteger(qty) || qty < 1 || qty > maxScraps - scraps.length) {
      message.textContent =
        scraps.length === maxScraps
          ? "Inventory is full. Remove unused pieces first."
          : "Enter a whole quantity from 1 to " +
            (maxScraps - scraps.length) +
            ".";
      $("scrapQty").focus();
      return;
    }
    const [w, h] = dimensions;
    const { t, nominal } = part;
    if (
      !add(
        Array(qty).fill({
          w,
          h,
          t,
          nominal,
          squared: $("scrapSquared").checked,
        }),
      )
    )
      return;
    for (const id of sizeFields) $(id).value = "";
    sizes.clear();
    $("scrapQty").value = "1";
    syncPickers();
    $("scrapAlong").focus();
  };

  return function display(job, trim = 0) {
    const { parts = [], sheets, allParts = [] } = job ?? {};
    const previous = menu.value;
    const selected = new Set(parts.map(materialKey));
    stock.clear();
    for (const p of [...parts, ...allParts]) {
      const key = materialKey(p);
      if (!stock.has(key) || p.estimate) stock.set(key, p);
    }
    menu.replaceChildren();
    for (const [key, p] of stock)
      menu.add(
        new Option(
          stockLabel(p) +
            (p.estimate ? " · verify" : "") +
            (selected.has(key) ? "" : " · other parts"),
          key,
        ),
      );
    const scope = $("cutScope").value;
    if (
      stock.has(previous) &&
      (form.dataset.scope === scope || selected.has(previous))
    )
      menu.value = previous;
    form.dataset.scope = scope;
    form.hidden = !stock.size;
    if (form.dataset.units && form.dataset.units !== units) {
      for (const id of sizeFields) {
        const n = sizes.get(id);
        $(id).value = Number.isFinite(n) ? entryLength(n, units, " ") : "";
      }
      syncPickers();
    }
    form.dataset.units = units;

    const used = new Map();
    sheets?.forEach((s, i) => {
      if (s.isScrap) used.set(s.scrapId, i + 1);
    });
    const forecast = scraps.filter((s) => s.planned);
    const pending = forecast.length;
    const reserved = scraps.filter((s) => s.reserved).map((s) => "S" + s.id);
    const saved = pending > 0 || reserved.length > 0;
    $("scrapStatus").textContent = scraps.length
      ? scraps.length -
        pending +
        " on hand · " +
        (!toggle.checked ? "off" : used.size + " in use") +
        (pending ? " · " + pending + " planned" : "")
      : "Add offcuts";
    const list = $("scrapList");
    list.replaceChildren();
    function status(s) {
      if (s.planned)
        return s.parent ? "Planned · replaces S" + s.parent : "Planned";
      if (used.has(s.id)) return "Sheet " + used.get(s.id);
      if (s.reserved) return "Reserved in saved plan";
      if (!toggle.checked || !sheets) return "On hand";
      if (!selected.has(materialKey(s)))
        return "No matching stock in this list";
      return parts.some((p) => fitsScrap(s, p, trim))
        ? "Unused"
        : "Too small along or across grain";
    }
    for (const piece of scraps) {
      const item = row(piece, status(piece), change);
      if (used.has(piece.id)) item.className = "in-use";
      list.append(item);
    }
    const planned = sheets ? leftovers(sheets) : [];
    const changed =
      saved &&
      (!sheets ||
        reserved.length !== used.size ||
        scraps.some((s) => s.reserved && !used.has(s.id)) ||
        pending !== planned.length ||
        planned.some((p, i) =>
          ["parent", "w", "h", "t", "nominal"].some(
            (k) => p[k] !== forecast[i][k],
          ),
        ));
    $("nextInventory").hidden = !saved;
    $("stockChange").textContent =
      (changed ? "The layout has changed since you saved. " : "") +
      (reserved.length ? "Remove " + reserved.join(", ") + ". " : "") +
      "Add " +
      pending +
      (pending === 1 ? " leftover." : " leftovers.");
    $("leftovers").hidden = saved || !(planned.length || used.size);
    $("offcutMinimum").textContent = planned.length
      ? "Keep leftovers at least " +
        measure(2) +
        " × " +
        measure(2) +
        " for the next job."
      : "No reusable leftovers. Set aside used pieces for removal after cutting.";
    $("saveOffcuts").textContent =
      planned.length > maxScraps
        ? "Save planned offcuts"
        : planned.length
          ? "Save planned offcuts (" + planned.length + ")"
          : "Record used stock";
    $("saveOffcuts").onclick = () => {
      if (scraps.length + planned.length > maxScraps) {
        message.textContent =
          "Limit of " +
          maxScraps +
          " offcuts. Add the pieces you want to keep by hand.";
        return;
      }
      add(planned, used);
    };
  };
}
