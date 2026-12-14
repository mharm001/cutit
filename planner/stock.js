import { stripPack } from "../src/cut-plan.js";
import {
  EPS,
  nominalThickness,
  parseLength,
  sheetSizes,
} from "../src/shop-measure.js";

// Nominal is the size to buy. Only the measured thickness, or a visibly
// identified estimate before measurement, enters the geometry.
export function sheetStock(raw, nominal, fallback) {
  const actual = parseLength(raw ?? "", "in");
  if (actual === null && !nominal && fallback) return fallback;
  return {
    actual: actual ?? nominal ?? NaN,
    nominal: nominal ?? nominalThickness(actual),
    estimate: actual === null && !!nominal,
  };
}

export function projectStock(wall, front, defaults) {
  const sides = sheetStock(wall, defaults.wallNominal);
  return {
    wall: sides,
    front: sheetStock(front, defaults.frontNominal, sides),
    stock: sheetStock(defaults.stock, defaults.stockNominal, sides),
    bottomStock: sheetStock(
      defaults.bottomStock,
      defaults.bottomStockNominal,
      sheetStock("", 1 / 2),
    ),
  };
}

export function drawerStock(box, project) {
  return {
    stock: sheetStock(box.stock, box.stockNominal, project.stock),
    bottomStock: sheetStock(
      box.bottomStock,
      box.bottomStockNominal,
      project.bottomStock,
    ),
  };
}

export const validLabel = (value) =>
  value === undefined || sheetSizes.includes(value);

// Avoid splitting a sheet over conversion noise from an equivalent metric entry.
export function materialKey(part) {
  return [part.nominal, part.t].map((n) => Math.round(n / EPS)).join("/");
}

export const maxScraps = 500;

export function fitsScrap(s, part, trim) {
  const allowance = s.squared ? 0 : 2 * trim;
  return (
    !s.planned &&
    materialKey(s) === materialKey(part) &&
    part.along <= s.w - allowance + EPS &&
    part.across <= s.h - allowance + EPS
  );
}

export function validScraps(items) {
  const positive = (n) => Number.isFinite(n) && n > 0 && n <= 1000;
  const id = (n) => Number.isSafeInteger(n) && n > 0;
  return (
    Array.isArray(items) &&
    items.length <= maxScraps &&
    items.every(
      (s) =>
        s &&
        id(s.id) &&
        [s.w, s.h, s.t, s.nominal].every(positive) &&
        [s.planned, s.reserved, s.squared].every(
          (v) => v === undefined || typeof v === "boolean",
        ) &&
        !(s.planned && s.reserved) &&
        (s.parent === undefined ||
          (s.planned &&
            id(s.parent) &&
            s.parent < s.id &&
            items.some((p) => p?.id === s.parent && p.reserved))),
    ) &&
    new Set(items.map((s) => s.id)).size === items.length
  );
}

// Large jobs repeat a set at a time. Only a layout using new stock can
// repeat unchanged. An offcut belongs to exactly one physical sheet map.
export function packStock(panels, key, scraps, kerf, trim, copies) {
  let available = scraps.filter((s) => !s.planned && materialKey(s) === key);
  const result = [];
  while (copies > 0) {
    const plan = stripPack(panels, 96, 48, kerf, available, trim);
    if (!plan) return null;
    const used = new Set(plan.filter((s) => s.isScrap).map((s) => s.scrapId));
    const count = used.size ? 1 : copies;
    for (const sheet of plan) result.push({ ...sheet, copies: count });
    copies -= count;
    available = available.filter((s) => !used.has(s.id));
  }
  return result;
}
