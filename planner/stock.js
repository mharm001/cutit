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
