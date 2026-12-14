// Geometry is stored in inches. Unit selection only affects entry and presentation.
export const MM = 25.4;
export const EPS = 1e-8;
export const inchSteps = [64, 32, 16, 8];
// Buying labels only. An explicit sheet label takes precedence in the planner.
export const sheetSizes = [1/8, 1/4, 3/8, 1/2, 5/8, 3/4, 7/8, 1];
export function nominalThickness(t) {
  return sheetSizes.find(n => t >= n - 1/16 - EPS && t <= n + 1/64 + EPS) ?? t;
}
const decimal = (n, digits) => String(Number(n.toFixed(digits)));

// Recover a reduced fraction for exact dimensions, including metric hardware
// deductions and equal cabinet splits. Free-form geometry may be irrational.
export function inchFraction(value, separator = "-") {
  if (!Number.isFinite(value)) return "—";
  const magnitude = Math.abs(value);
  const whole = Math.floor(magnitude);
  const remainder = magnitude - whole;
  let term = remainder;
  let previousNum = 1, previousDen = 0, num = 0, den = 1;
  const tolerance = 8 * Number.EPSILON * Math.max(1, magnitude);
  // Keep exact caliper readings legible. Tape marks still use mixed fractions.
  if (Math.abs(magnitude - Math.round(magnitude * 128) / 128) > tolerance &&
      Math.abs(magnitude - Number(magnitude.toFixed(6))) <= tolerance)
    return decimal(value, 6);
  while (Math.abs(remainder - num / den) > tolerance) {
    const reciprocal = 1 / term;
    const coefficient = Math.floor(reciprocal);
    const nextDen = coefficient * den + previousDen;
    if (nextDen > 100_000) {
      // Ignore noise within the planner's 1/64″ mark tolerance, then keep one significant digit of the gap.
      const gap = Math.abs(magnitude - Math.round(magnitude));
      if (gap * 64 < EPS) return "≈" + Math.round(value);
      return "≈" + decimal(value, Math.max(5, Math.ceil(-Math.log10(gap))));
    }
    [previousNum, num] = [num, coefficient * num + previousNum];
    [previousDen, den] = [den, nextDen];
    term = reciprocal - coefficient;
  }
  const sign = value < 0 ? "−" : "";
  if (num === den) return sign + (whole + 1);
  if (num === 0) return sign + whole;
  return sign + (whole ? whole + separator : "") + num + "/" + den;
}

export function formatLength(n, units = "in") {
  if (!Number.isFinite(n)) return "—";
  if (units === "mm") return decimal(n * MM, 4) + " mm";
  return inchFraction(n) + '"';
}

// A displayed approximation is not a valid input or a replacement for a reading.
export function entryLength(n, units, separator = "-") {
  if (units === "mm") return decimal(n * MM, 4);
  const inches = inchFraction(n, separator);
  return inches.startsWith("≈") ? String(n) : inches;
}
// A tape mark is an aid for hardware-derived dimensions. The approximation
// marker is carried onto the shop packet; calculations keep the source value.
export function shopLength(n,units="in") {
  if(units==="in" && Number.isFinite(n) && Math.abs(n-Math.round(n*128)/128)>EPS)
    return "≈"+formatLength(Math.round(n*64)/64);
  return formatLength(n,units);
}
export function parseLength(text, units) {
  const entry=text.trim().replace(/−/g,"-");
  if(!entry) return null;
  const raw=entry.replace(units==="mm" ? /\s*mm$/i : /\s*["″”]$/,"").trim();
  if (/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return Number(raw) / (units === "mm" ? MM : 1);
  const m = units === "in" && raw.match(/^(-?)(?:(\d+)[ -]+)?(\d+)\/(\d+)$/);
  return m && +m[4] ? (m[1] ? -1 : 1) * (Number(m[2] || 0) + Number(m[3])/Number(m[4])) : NaN;
}

export const inchMarks = Array.from({ length: 64 }, (_, i) => inchFraction(i / 64));
const stockMarks = [...inchMarks.slice(1), "1"];

// Keep the current whole inches. Stock and groove menus also offer every size up to 1″.
export function inchMenu(text, stock = false) {
  const n = parseLength(text, "in");
  const valid = Number.isFinite(n) && n >= 0;
  const whole = valid ? Math.floor(n) : 0;
  const marks = stock ? stockMarks.slice() : [];
  if (!stock || (valid && n > 1)) {
    for (let i = stock && whole === 1 ? 1 : 0; i < inchMarks.length; i++) {
      marks.push(!whole ? inchMarks[i] : i ? whole + " " + inchMarks[i] : String(whole));
    }
  }
  const value = valid ? entryLength(n, "in", " ") : "";
  // Opening the picker must not round a pasted or hardware-derived value.
  if (!marks.includes(value)) marks.unshift(value);
  return { marks, value };
}

// Tape marks are a presentation of the original measurement. Never feed a
// formatted mark back into stock thickness, runner fit, nesting or clearance.
export function tapeLength(value,units,increment) {
  if (units!=="in" || !increment || !Number.isFinite(value)) return formatLength(value,units);
  const mark=Math.round(value*increment)/increment;
  return (Math.abs(mark-value)>EPS ? "≈" : "")+formatLength(mark,units);
}

export function boxTapeIncrement(group) {
  return group.boxPlan?.tapeIncrement ?? group.fronts?.increment ?? group.boxPlan?.increment ?? 0;
}

// A saw instruction must identify the true cut when its tape mark is approximate.
export function cutTicketLength(value,units,increment) {
  if (!increment) {
    const cut=formatLength(value,units), reference=tapeLength(value,units,64);
    return cut===reference || cut==="≈"+reference ? cut : cut+" ("+reference+")";
  }
  const mark=tapeLength(value,units,increment);
  if (!mark.startsWith("≈")) return mark;
  const fine = formatLength(value,units);
  return fine === mark ? mark : mark+" ("+fine+(fine.startsWith("≈") ? " fine" : " exact")+")";
}
