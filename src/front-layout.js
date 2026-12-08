import { resolveFrontPrecision } from "./front-precision.js";

export function rowWeights(count, mode) {
  if (mode === "golden") {
    const phi = (1 + Math.sqrt(5)) / 2;
    return Array.from({ length: count }, (_, row) => phi ** row);
  }
  const weights = Array(count).fill(1);
  if (mode === "fibonacci" && count > 1) {
    weights[1] = 2;
    for (let i = 2; i < count; i++) weights[i] = weights[i-1] + weights[i-2];
  }
  return weights;
}

export function divideByWeight(ticks, weights) {
  const total = weights.reduce((sum,w) => sum+w, 0);
  let weight = 0, previous = 0;
  return weights.map(w => {
    weight += w;
    const boundary = Math.round(ticks * weight / total);
    const size = boundary - previous;
    previous = boundary;
    return size;
  });
}

// Allocate whole 1/64-inch ticks so the layout closes exactly at both edges.
function evenShare(ticks, count, i) {
  return Math.round(ticks * (i + 1) / count) - Math.round(ticks * i / count);
}

function divideEvenly(ticks, count) {
  return Array.from({ length: count }, (_, i) => evenShare(ticks, count, i));
}

export const bandPresets = { pvc: 1 / 16, iron: 1 / 32, bare: 0 };

export function newFronts() {
  return { gap: 1/8, perimeter: 1/16, band: "pvc", measured: 1/16,
    distribution: "golden", door: "none", doorWidth: null, heights: [null, null, null] };
}

export function baySettings(group) {
  const f = group.fronts, count = group.qty || 1;
  return Array.from({ length: count }, (_, col) => {
    if (f.bays?.[col]) return f.bays[col];
    const door = !f.bays && ((f.door === "left" && col === 0) || (f.door === "right" && col === count - 1));
    return { kind: door ? "door" : "drawers", width: door ? f.doorWidth : null,
      distribution: f.bays ? "golden" : f.distribution ?? "custom", heights: f.bays ? [null,null,null] : f.heights ?? [null,null,null] };
  });
}

const validInches = n => Number.isFinite(n) && n >= 0 && Number.isInteger(n * 64);

function bayWidths(bays, total) {
  const automatic = bays.filter(b => b.width == null);
  const remaining = total - bays.reduce((sum,b) => sum + (b.width ?? 0) * 64, 0);
  if (!automatic.length && remaining !== 0) return null;
  const shares = divideEvenly(remaining, automatic.length);
  const widths = bays.map(b => b.width == null ? shares.shift() : b.width * 64);
  // A single automatic door absorbs the rounding remainder so matched drawers agree.
  const doors = automatic.filter(b => b.kind === "door");
  if (doors.length === 1) {
    const common = Math.round(remaining / automatic.length);
    bays.forEach((bay,i) => {
      if (bay.width == null) widths[i] = bay === doors[0] ? remaining - common*(automatic.length-1) : common;
    });
  }
  return widths;
}

// Measured cabinet widths include both case sides. Auto widths share the balance.
export function measuredWidths(group) {
  if (group.widthMode !== "custom") return null;
  const requested = Array.from({length:group.qty || 1}, (_,i) => group.cabinetWidths?.[i] ?? null);
  if (requested.some(w => w !== null && (!validInches(w) || w === 0)))
    return {error:"Each measured cabinet width must be greater than zero."};
  const ticks = bayWidths(requested.map(width => ({width})),group.w*64);
  if (!ticks || ticks.some(n => n <= 0)) return {
    error:"Cabinet widths must add up to the opening width. Adjust a measurement or leave a cabinet on Auto.",
    balance:group.w-requested.reduce((sum,w)=>sum+(w??0),0),
  };
  return {widths:ticks.map(n => n/64)};
}

// Round shared cabinet boundaries once so the assembled cases fill the opening.
export function cabinetWidthAt(group, col, layout, measured) {
  const count = group.qty || 1;
  const ticks = group.w * 64;
  return measured?.widths?.[col] ?? layout?.bays?.[col]?.caseWidth ??
    evenShare(ticks, count, col) / 64;
}

// Project requested integer ticks onto a fixed sum with the smallest squared adjustments.
export function fitHeights(requested, total, minimum, maximum) {
  if (!requested.length || total < requested.length*minimum || total > requested.length*maximum) return null;
  const clamp = n => Math.min(maximum, Math.max(minimum, n));
  const sum = values => values.reduce((a,b) => a+b,0);
  let low = minimum - Math.max(...requested), high = maximum - Math.min(...requested);
  while (low < high) {
    const shift = Math.ceil((low + high)/2);
    if (sum(requested.map(n => clamp(n + shift))) <= total) low = shift;
    else high = shift - 1;
  }
  const fitted = requested.map(n => clamp(n + low));
  let extra = total - sum(fitted);
  for (let i=0; i<fitted.length && extra>0; i++) {
    if (requested[i]+low >= minimum && fitted[i] < maximum) {
      fitted[i]++;
      extra--;
    }
  }
  return fitted;
}

function rowSizes(bay, available, gap, band) {
  if (bay.kind === "door") return [available];
  if (bay.kind === "open") return [];
  const count = bay.heights.length;
  const total = available - gap * (count - 1);
  if (total <= 0) return null;
  if (bay.distribution === "same") return Array(count).fill(Math.floor(total/count));
  if (bay.distribution !== "custom") return divideByWeight(total, rowWeights(count, bay.distribution));
  const auto = bay.heights.filter(h => h === null).length;
  const remaining = total - bay.heights.reduce((sum,h) => sum + (h ?? 0)*64, 0);
  const shares = divideEvenly(Math.max(0,remaining),auto);
  const targets = bay.heights.map(h => h === null ? shares.shift() : h*64);
  return fitHeights(targets, total, 2*band + 1, 48*64 + 2*band);
}

export function frontLayout(group, policy = group.fronts?.fitPolicy) {
  const f = group.fronts;
  if (!f) return null;
  const band = f.band === "custom" ? f.measured : bandPresets[f.band];
  if (![group.w,group.h,f.gap,f.perimeter,band].every(validInches)) return { error: "Enter dimensions in increments of 1/64 inch." };
  const settings = baySettings(group);
  if (settings.some(b => !["door","drawers","open"].includes(b.kind) || (b.width != null && !validInches(b.width))
      || !Array.isArray(b.heights) || b.heights.length < 1 || b.heights.length > 20 || !b.heights.every(h => h === null || validInches(h))))
    return { error: "Check the cabinet front widths and row heights." };
  const gap = f.gap * 64, edge = f.perimeter * 64;
  const measured = measuredWidths(group);
  if (measured?.error) return measured;
  // Split a reveal at each joint. For an odd tick, allocate it just once.
  const widths = measured ? measured.widths.map((w,i) => w*64 -
    (i === 0 ? edge : Math.ceil(gap/2)) -
    (i === settings.length-1 ? edge : Math.floor(gap/2))) :
    bayWidths(group.widthMode ? settings.map(b=>({...b,width:null})) : settings,
      group.w*64 - edge*2 - gap*(settings.length-1));
  if (!widths || widths.some(w => w <= 0))
    return { field:"layout", error: "Front widths and gaps must fill the opening. Leave one width on Auto or adjust the fixed widths." };
  const fullHeight = group.h*64 - 2*edge;
  if (fullHeight <= 0) return { field:"perimeter", error: "The outer gaps exceed the opening height." };
  const bays = [];
  let x = edge;
  for (const [col,b] of settings.entries()) {
    const heights = rowSizes(b, fullHeight, gap, band*64);
    if (!heights) return { field:"rows", col, error: `Cabinet ${col+1}: the opening, gaps and stock cannot accommodate this many faces.` };
    if (b.kind !== "open" && Math.min(widths[col], ...heights) <= band*128)
      return { field:"band", col, error: `Cabinet ${col+1}: gaps or banding leave too little plywood.` };
    const caseWidth = measured ? measured.widths[col] : !group.widthMode && f.fitCases ? (widths[col] + (col === 0 ? edge : gap/2) +
      (col === settings.length-1 ? edge : gap/2))/64 : cabinetWidthAt(group,col);
    const unused = b.distribution === "same" && b.kind === "drawers"
      ? fullHeight - heights.reduce((a,h) => a+h,0) - gap*(heights.length-1) : 0;
    bays.push({ ...b, extraBottom:unused/64, x:x/64, w:widths[col]/64, caseWidth, rows:heights.map(h => h/64) });
    x += widths[col] + gap;
  }
  const faces = [];
  const doorCount = bays.filter(b => b.kind === "door").length;
  let drawer = 0, door = 0;
  const ys = bays.map(() => f.perimeter);
  for (let row = 0; row < Math.max(...bays.map(b => b.rows.length)); row++) {
    for (const [col,b] of bays.entries()) {
      const h = b.rows[row];
      if (h == null) continue;
      const id = b.kind === "door" ? (doorCount === 1 ? "Door" : `Door ${++door}`) : `D${++drawer}`;
      faces.push({ id, col, row, x:b.x, y:ys[col], w:b.w, h, cutW:b.w-2*band, cutH:h-2*band });
      ys[col] += h + f.gap;
    }
  }
  const exact = {faces,bays,band};
  const step = f.increment === 16 ? 4 : f.increment === 8 ? 8 : 0;
  return step ? resolveFrontPrecision(group,exact,step,policy === "clearance" ? "clearance" : "gaps",measured) : exact;
}

export function facesToCut(layout, scope) {
  if (!layout?.faces) return [];
  if (scope === "drawers") return layout.faces.filter(face => layout.bays[face.col].kind === "drawers");
  return layout.faces;
}
