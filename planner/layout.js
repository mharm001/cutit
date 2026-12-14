import { divideByWeight, fitHeights, rowWeights } from "../src/front-layout.js";
import { cabinetDepths, defaultBackFit } from "../src/cabinet-depth.js";
import {
  boxDefaults,
  bracketPositions,
  fitsTandemWall,
  planBoxes,
} from "../src/box-planner.js";
import {
  EPS,
  MM,
  formatLength,
  inchFraction,
  inchSteps,
  parseLength,
} from "../src/shop-measure.js";

export let run = 59 + 7 / 8;
export let height = 23 + 3 / 4;
export let spaceDepth = 23.5,
  depth = 23.5,
  closedDepth = 23.5,
  repeats = 1,
  allowance = 0;
export function updateSpace(values, hasFronts, depthMode) {
  const [w, h, d, a] = values.slice(0, 4).map((s) => parseLength(s, "in"));
  const copies = Number(values[4]);
  if (!Number.isFinite(w) || w <= 0)
    throw Error("Enter the clear width of one set.");
  if (!Number.isFinite(h) || h <= 2 * stock)
    throw Error(
      "Clear height must exceed " +
        measure(2 * stock) +
        " to fit the floor and rails.",
    );
  const faces = hasFronts ? frontStock : 0;
  const requiredDepth = depthMode === "finished" ? faces : 0;
  if (!Number.isFinite(d) || d <= requiredDepth)
    throw Error(
      "Allow more than " +
        measure(requiredDepth) +
        " in depth for the cabinet and any fronts.",
    );
  if (!Number.isFinite(a) || a < 0 || a >= w)
    throw Error(
      "Enter a side allowance from zero up to the clear width, leaving room for the cabinets.",
    );
  if (Math.max(w, h, d) > 1000)
    throw Error("Each space dimension must be at most " + measure(1000) + ".");
  if (!Number.isInteger(copies) || copies < 1 || copies > 20)
    throw Error("Use a whole number from 1 to 20 for identical sets.");
  run = w;
  height = h;
  spaceDepth = d;
  depth = d - requiredDepth;
  closedDepth = depth + faces;
  allowance = a;
  repeats = copies;
}
export let stock = 45 / 64;
export let gap = 1 / 16;
export let band = 1 / 16;
export let frontStock = stock;
export function setConstruction(wall, g, b, front = "") {
  const t = parseLength(wall, "in"),
    seam = parseLength(g, "in"),
    edge = parseLength(b, "in");
  const frontThickness = parseLength(front, "in") ?? t;
  if ([t, frontThickness].some((v) => !Number.isFinite(v) || v <= 0 || v > 3))
    throw Error(
      `Enter wall and front thicknesses greater than zero and up to ${measure(3)}.`,
    );
  if (
    !Number.isFinite(seam) ||
    seam < 0 ||
    seam > 1 ||
    !Number.isFinite(edge) ||
    edge < 0 ||
    edge > 1
  )
    throw Error(
      `Enter a front gap and edge banding between ${measure(0)} and ${measure(1)}.`,
    );
  stock = t;
  frontStock = frontThickness;
  gap = seam;
  band = edge;
}
export function panelFit(frame) {
  if (frame.fit && frame.fit !== "auto") return frame.fit;
  return defaultBackFit(
    parseLength(frame.thickness ?? "", "in") ?? frame.nominal ?? 1 / 4,
  );
}

export function cabinetFrame(cab, width, kerf) {
  const raw = cab.frame ?? {};
  const { top = "rails", coverage = "full" } = raw;
  const panel = raw.back === "full";
  const back = panel ? panelFit(raw) : (raw.back ?? "none");
  function size(field, fallback) {
    return raw[field]?.trim() ? parseLength(raw[field], "in") : fallback;
  }
  const thickness = panel
    ? size("thickness", raw.nominal ?? 1 / 4)
    : back === "rails"
      ? stock
      : 0;
  const setback = back === "inset" ? size("setback", 0) : 0;
  const topWidth = top === "rails" ? size("topWidth", 4) : 0;
  const backWidth = back === "rails" ? size("backWidth", 4) : 0;
  const clear = width - 2 * stock;
  const { clearDepth, sideDepth, deckDepth } = cabinetDepths(
    depth,
    back,
    thickness,
    setback,
  );
  const backHeight = panel ? height - (coverage === "short" ? kerf / 2 : 0) : 0;
  if (panel && !(thickness > 0 && thickness <= 3))
    throw Error(
      "Enter a back thickness greater than zero and up to " +
        measure(3) +
        ", or select No back.",
    );
  if (!(setback >= 0 && clearDepth > 0) || (panel && !(backHeight > 0)))
    throw Error(
      back === "rails"
        ? "The rear stringers need more cabinet depth than the wall thickness."
        : "Check the back thickness, recess and cabinet depth.",
    );
  if (top === "rails" && !(topWidth > 0 && 2 * topWidth <= deckDepth + EPS))
    throw Error(
      "Two top stringers must fit within " +
        measure(deckDepth) +
        ". Reduce their width or use a full top.",
    );
  if (
    back === "rails" &&
    !(backWidth > 0 && 2 * backWidth <= height - 2 * stock + EPS)
  )
    throw Error(
      "Two back stringers must fit within " +
        measure(height - 2 * stock) +
        ". Reduce their width or use a panel.",
    );
  return {
    back,
    top,
    thickness,
    setback,
    topWidth,
    backWidth,
    backHeight,
    clear,
    clearDepth,
    sideDepth,
    deckDepth,
  };
}
export const hasFace = (cab) =>
  cab.type === "Door" ||
  (cab.type === "Drawers" && cab.separateFaces !== false);
// Cabinet profile shank height from the corresponding Blum product data sheets.
export const profileHeight = 47.5 / MM;
const profiles = {
  "563F": {
    9: "1206050/blum-563f2290b10",
    12: "911217/blum-563f3050b",
    15: "850351/blum-563f3810b",
    18: "893173/blum-563f4570b",
    21: "850352/blum-563f5330b",
  },
  "563H": {
    9: "1079666/blum-b563h2290b10",
    12: "958947/blum-563h3050b",
    15: "958954/blum-563h3810b",
    18: "900610/blum-563h4570b",
    21: "869746/blum-563h5330b",
  },
};
export function profileSpec(slide, length) {
  const sheet = profiles[slide]?.[length];
  return (
    sheet &&
    "https://s1.img-b.com/build.com/mediabase/specifications/blum/" +
      sheet +
      "-specification-sheet.pdf"
  );
}
export function rowName(row) {
  return "Drawer " + (row + 1);
}
const sum = (values) => values.reduce((a, b) => a + b, 0);

export let units = "in";
export function setUnits(next) {
  units = next === "mm" ? "mm" : "in";
}
export const increments = [0, ...inchSteps, MM, 2 * MM];
export function markName(increment) {
  if (!increment) return "Exact";
  return inchSteps.includes(increment)
    ? "1/" + increment + "″"
    : formatLength(1 / increment, "mm");
}
export function measure(value) {
  if (!Number.isFinite(value)) return "—";
  if (units === "mm") return formatLength(value, units);
  return inchFraction(value, " ") + "″";
}

export function onMark(value, precision) {
  return (
    !precision ||
    Math.abs(value * precision - Math.round(value * precision)) < EPS
  );
}

// Keep the sizing grid when units change. Only the tape reference follows the display.
export function tapePrecision(precision) {
  return units === "in" && precision && !inchSteps.includes(precision)
    ? 64
    : precision;
}
export function tape(value, precision) {
  if (units === "mm" || !precision || !Number.isFinite(value))
    return measure(value);
  precision = tapePrecision(precision);
  return (
    (onMark(value, precision) ? "" : "≈") +
    measure(Math.round(value * precision) / precision)
  );
}

// Keep sub-tick gaps visible and give placement dimensions in the original grid.
export function caseSize(value, precision, showFit = false) {
  if (tapePrecision(precision) === precision || onMark(value, 64))
    return measure(value);
  const mark = value > 0 && value < 1 / 128 ? "<1/64″" : tape(value, 64);
  return showFit ? mark + " (" + formatLength(value, "mm") + ")" : mark;
}

function readEntries(raw, minSize, label) {
  const values = raw.map((v) => parseLength(v, "in"));
  if (
    values.some(
      (v) => v !== null && (!Number.isFinite(v) || v < minSize || v > 1000),
    )
  ) {
    throw Error(
      "Enter " + label + " in " + units + " or leave the field on Auto.",
    );
  }
  return values;
}

export function caseLayout(mode, precision, raw) {
  const fixed =
    mode === "Measured"
      ? readEntries(raw, 2 * stock + 1 / 8, "a usable outside width")
      : raw.map(() => null);
  const free = fixed.filter((v) => v === null).length;
  const available = run - allowance - sum(fixed);
  if (available < -EPS)
    throw Error(
      "The entered cabinets exceed the available width by " +
        measure(-available) +
        ".",
    );
  const parts = [];
  if (free) {
    if (!precision) parts.push(...Array(free).fill(available / free));
    else {
      const ticks = Math.floor(available * precision + EPS);
      const counts =
        mode === "Identical widths"
          ? Array(free).fill(Math.floor(ticks / free))
          : divideByWeight(ticks, Array(free).fill(1));
      parts.push(...counts.map((n) => n / precision));
    }
  }
  const widths = fixed.map((v) => v ?? parts.shift());
  if (widths.some((v) => v <= 2 * stock))
    throw Error("Leave enough space for both side panels in every cabinet.");
  return {
    widths,
    precision,
    clearance: Math.max(0, run - sum(widths)),
    built: sum(widths),
  };
}

export function customEntries(cab) {
  return Array.from({ length: cab.count }, (_, i) => cab.raw[i] ?? "");
}

export function frontLayout(cab, index, widths, precision) {
  // Equal cases receive equal faces. The inside seams stay fixed and the
  // two ends share the remaining horizontal reveal.
  const countCases = widths.length;
  const minimumDeduction = ((countCases + 1) * gap) / countCases;
  const tickDeduction = precision
    ? Math.ceil((minimumDeduction + 2 * band) * precision - EPS) / precision -
      2 * band
    : minimumDeduction;
  // A tiny gap can leave no room to move an end front onto a tape mark.
  const deduction =
    (countCases - 2) * tickDeduction > (countCases - 1) * gap + EPS
      ? minimumDeduction
      : tickDeduction;
  const edgeGap = (countCases * deduction - (countCases - 1) * gap) / 2;
  const leftInset = edgeGap - index * (deduction - gap);
  const width = widths[index] - deduction;
  if (hasFace(cab) && (width <= 2 * band || height - 2 * gap <= 2 * band))
    throw Error("The gaps and banding leave no plywood for this front.");
  const placement = { edgeGap, leftInset, rightInset: deduction - leftInset };
  if (cab.type !== "Drawers")
    return {
      ...placement,
      width,
      heights: cab.type === "Door" ? [height - 2 * gap] : [],
      extra: 0,
    };
  const edging = hasFace(cab) ? band : 0;
  const count = cab.count;
  const faceBudget = height - (count + 1) * gap;
  if (faceBudget <= count * 2 * edging)
    throw Error(
      "This many fronts leave too little room for the gaps and edge banding.",
    );
  if (count === 1)
    return { ...placement, width, heights: [faceBudget], extra: 0 };
  let heights;
  if (cab.mode === "Same height") {
    const blank = faceBudget / count - 2 * edging;
    const cut = precision
      ? Math.floor(blank * precision + EPS) / precision
      : blank;
    if (cut <= EPS)
      throw Error(
        "Use finer precision or reduce the drawer count to leave room for plywood.",
      );
    heights = Array(count).fill(cut + 2 * edging);
  } else if (cab.mode === "Custom") {
    // Entries are finished dimensions. Only Auto rows may absorb a remainder.
    const values = readEntries(
      customEntries(cab),
      2 * edging + 1 / 64,
      "a finished height greater than the banding",
    );
    const free = values.filter((v) => v === null).length;
    const balance = faceBudget - sum(values);
    if (balance < -EPS)
      throw Error(
        "The fronts exceed the available height by " +
          measure(-balance) +
          ". Reduce a height or clear a row to use Auto.",
      );
    let auto = [];
    if (free) {
      const blanks = balance - 2 * free * edging;
      const ticks = precision && Math.floor(blanks * precision + EPS);
      if (blanks <= EPS || (precision && ticks < free))
        throw Error(
          "Leave more height for the Auto rows or reduce the drawer count.",
        );
      auto = precision
        ? divideByWeight(ticks, Array(free).fill(1)).map(
            (n) => n / precision + 2 * edging,
          )
        : Array(free).fill(balance / free);
    }
    heights = values.map((v) => v ?? auto.shift());
  } else {
    const weights = rowWeights(count, "golden");
    const targets = weights.map((w) => (faceBudget * w) / sum(weights));
    const unit = precision || 1;
    const available = (faceBudget - 2 * count * edging) * unit;
    const blankBudget = precision ? Math.floor(available + EPS) : available;
    const min = precision ? 1 : 1 / 64;
    let fitted = fitHeights(
      targets.map((n) => (n - 2 * edging) * unit),
      blankBudget,
      min,
      blankBudget,
    );
    if (!fitted)
      throw Error(
        "These fronts cannot fit at the selected precision. Reduce the count, gaps or banding.",
      );
    if (precision) {
      // Round one shared budget. Give residual ticks to the largest fractions.
      const whole = fitted.map((n) => Math.floor(n + EPS));
      const order = fitted
        .map((n, i) => ({ i, fraction: n - whole[i] }))
        .sort((a, b) => b.fraction - a.fraction || a.i - b.i);
      order
        .slice(0, Math.round(blankBudget - sum(whole)))
        .forEach(({ i }) => whole[i]++);
      fitted = whole;
    }
    heights = fitted.map((n) => n / unit + 2 * edging);
  }
  return {
    ...placement,
    width,
    heights,
    extra: Math.max(0, faceBudget - sum(heights)),
  };
}

export function drawerPlan(
  index,
  cases,
  fronts,
  precision,
  bracketHeight,
  settings = {},
) {
  if (!Number.isFinite(bracketHeight) || bracketHeight <= 0)
    throw Error("Check the slide profile height in Drawer boxes or Shop.");
  if (settings.bays?.[index]?.width >= cases.widths[index])
    throw Error(
      "The measured clear opening must be smaller than the outside cabinet width. Check both measurements.",
    );
  const spec = {
    ...boxDefaults(stock),
    length: 18,
    ...settings,
    bracketHeight,
    increment: precision || 0,
  };
  const group = {
    w: cases.built,
    h: height,
    d: depth,
    qty: cases.widths.length,
    boxPlan: spec,
  };
  let y = gap + fronts.extra;
  const faces = fronts.heights.map((h, row) => {
    const face = { id: rowName(row), col: index, row, h, y };
    y += h + gap;
    return face;
  });
  const layout = {
    bays: cases.widths.map((caseWidth) => ({ kind: "drawers", caseWidth })),
    faces,
  };
  const plan = planBoxes(
    group,
    stock,
    depth - cases.frames[index].clearDepth,
    true,
    index,
    layout,
  );
  if (plan.error) {
    if (plan.error.startsWith("Drawer wall thickness")) {
      const other = spec.slide === "563F" ? "563H" : "563F";
      const compatible = fitsTandemWall(other, spec.stock);
      throw Error(
        measure(spec.stock) +
          " drawer walls don’t fit the " +
          spec.slide +
          ". " +
          (compatible
            ? other + " fits this thickness."
            : "Check your measured wall thickness."),
      );
    }
    throw Error(plan.error);
  }
  if (!profileSpec(spec.slide, plan.length) && !settings.profileMeasured)
    throw Error(
      "Enter the measured slide profile height for this runner in Drawer boxes.",
    );
  const positions = bracketPositions(plan);
  if (positions[0].bottom > EPS)
    throw Error(
      "The lowest slide cannot rest on the floor with this front gap. Reduce the gap in Fronts.",
    );
  if (positions.some((r) => r.spacer !== null && r.spacer < -EPS))
    throw Error(
      "These slide brackets overlap. Increase the drawer spacing or check the profile height.",
    );
  return { plan, positions };
}

export function slideLayout(
  index,
  cases,
  fronts,
  precision,
  bracketHeight,
  settings,
) {
  return drawerPlan(index, cases, fronts, precision, bracketHeight, settings)
    .positions;
}
