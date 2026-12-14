import {hardwareFor,installedSeat} from "./box-planner.js";
import { EPS, inchSteps } from "./shop-measure.js";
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
  if (!Number.isInteger(ticks)) return weights.map(w => ticks*w/total);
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
  if (!Number.isInteger(ticks)) return ticks/count;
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

const validInches = n => Number.isFinite(n) && n >= 0;

function bayWidths(bays, total) {
  const automatic = bays.filter(b => b.width == null);
  const remaining = total - bays.reduce((sum,b) => sum + (b.width ?? 0) * 64, 0);
  if (!automatic.length && Math.abs(remaining) > EPS) return null;
  const shares = divideEvenly(remaining, automatic.length);
  const widths = bays.map(b => b.width == null ? shares.shift() : b.width * 64);
  // A single automatic door absorbs the rounding remainder so matched drawers agree.
  const doors = automatic.filter(b => b.kind === "door");
  if (doors.length === 1) {
    const common = Number.isInteger(remaining) ? Math.round(remaining / automatic.length) : remaining/automatic.length;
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
  if (![...requested,total,minimum,maximum].every(Number.isInteger)) {
    for (let i=0;i<60;i++){
      const shift=(low+high)/2;
      if(sum(requested.map(n=>clamp(n+shift)))<total) low=shift; else high=shift;
    }
    return requested.map(n=>clamp(n+(low+high)/2));
  }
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

// A seam is its centerline measured up from the exterior base. Solve each
// interval independently, preserving measured finished heights in that interval.
function measuredRows(bay,total,gap,edge,fullHeight,band) {
  const count=bay.heights.length;
  const weights=rowWeights(count,bay.distribution);
  const rows=[];
  let start=0, used=0;
  for(let i=0;i<count;i++) {
    const last=i===count-1;
    if(!last && bay.seams?.[i]==null) continue;
    const end=last ? total : fullHeight-edge-bay.seams[i]*64-gap*(i+0.5);
    const free=[];
    let remaining=end-used;
    for(let j=start;j<=i;j++) {
      if(bay.fixedHeights?.[j]==null) free.push(j);
      else { rows[j]=bay.fixedHeights[j]*64; remaining-=rows[j]; }
    }
    if(!free.length && Math.abs(remaining)>EPS) return null;
    const ws=free.map(j=>weights[j]);
    let values=divideByWeight(remaining,ws);
    if(bay.distribution==="custom" && free.length) {
      const targets=free.map((j,k)=>bay.heights[j]==null ? values[k] : bay.heights[j]*64);
      values=fitHeights(targets,remaining,2*band+1,48*64+2*band);
      if(!values) return null;
    }
    free.forEach((j,k)=>{rows[j]=values[k];});
    used=end;
    start=i+1;
  }
  return rows.every(n=>Number.isFinite(n) && n>2*band) ? rows : null;
}

export function hasFaceMeasurements(bay) {
  return bay.kind==="drawers" && bay.heights.some((_,i)=>bay.fixedHeights?.[i]!=null || (i<bay.heights.length-1 && bay.seams?.[i]!=null));
}

function rowSizes(bay, available, gap, band, edge) {
  if (bay.kind === "door") return [available];
  if (bay.kind === "open") return [];
  const count = bay.heights.length;
  const total = available - gap * (count - 1);
  if (total <= 0) return null;
  if (hasFaceMeasurements(bay)) return measuredRows(bay,total,gap,edge,available+2*edge,band);
  if (bay.distribution === "same") return Array(count).fill(Number.isInteger(total) ? Math.floor(total/count) : total/count);
  if (bay.distribution !== "custom") return divideByWeight(total, rowWeights(count, bay.distribution));
  const auto = bay.heights.filter(h => h === null).length;
  const remaining = total - bay.heights.reduce((sum,h) => sum + (h ?? 0)*64, 0);
  const shares = divideEvenly(Math.max(0,remaining),auto);
  const targets = bay.heights.map(h => h === null ? shares.shift() : h*64);
  return fitHeights(targets, total, 2*band + 1, 48*64 + 2*band);
}

// Bounds on cumulative finished face height, excluding gaps. A physical box
// must lie behind its own face. Endpoints and measured seams stay fixed.
function fitInstalledStack(group,settings,col,rows,stock,band) {
  const bay=settings[col], plan=group.boxPlan;
  if(!plan || bay.kind!=="drawers") return {rows};
  const count=rows.length, gap=group.fronts.gap, edge=group.fronts.perimeter;
  const total=(group.h-2*edge-gap*(count-1))*64;
  const low=Array(count+1).fill(0), high=Array(count+1).fill(total);
  high[0]=0;
  let anchored=false;
  for(const [c,other] of settings.entries()) {
    if(c!==col && (group.fronts.linkMeasuredFaces===false || other.kind!=="drawers" || other.heights.length!==count)) continue;
    const survey=plan.bays?.[c];
    const deck=survey?.floor ?? stock;
    for(let r=0;r<count;r++) {
      const input=survey?.rows?.[r];
      const seat=installedSeat(input,plan);
      if(seat==null) continue;
      anchored=true;
      const fromTop=group.h-deck-seat-edge-gap*r;
      low[r+1]=Math.max(low[r+1],fromTop*64);
      const usableMinimum=plan.bottom==="applied" ? 1/64 : hardwareFor(plan).recess+plan.bottomStock+1/64;
      high[r]=Math.min(high[r],(fromTop-(input.height ?? usableMinimum))*64);
    }
  }
  if(!anchored) return {rows};
  const minimum=rows.map((_,r)=>bay.fixedHeights?.[r]!=null ? bay.fixedHeights[r]*64 : band*128+1);
  const maximum=rows.map((_,r)=>bay.fixedHeights?.[r]!=null ? bay.fixedHeights[r]*64 : total);
  for(let i=1;i<count;i++){
    if(bay.seams?.[i-1]==null) continue;
    const boundary=(group.h-edge-bay.seams[i-1]-gap*(i-.5))*64;
    low[i]=Math.max(low[i],boundary); high[i]=Math.min(high[i],boundary);
  }
  // The exact fit closes at the case perimeter. The rounded candidate may use
  // extra bottom reveal provided it still covers every measured box.
  const installedBounds={low:[...low],high:[...high]};
  let previous=0;
  if(low[0]<=EPS && high[0]>=-EPS && rows.every((height,i)=>{
    previous+=height;
    return previous>=low[i+1]-EPS && previous<=high[i+1]+EPS;
  })) return {rows,installedBounds};
  low[count]=total;
  for(let i=count-1;i>=0;i--){
    low[i]=Math.max(low[i],low[i+1]-maximum[i]);
    high[i]=Math.min(high[i],high[i+1]-minimum[i]);
  }
  if(low.some((v,i)=>v>high[i]+EPS)) return null;
  let used=0,target=0;
  const fitted=[];
  for(let i=0;i<count;i++){
    target+=rows[i];
    const next=Math.max(low[i+1],used+minimum[i],Math.min(target,high[i+1],used+maximum[i]));
    fitted.push(next-used); used=next;
  }
  return {rows:fitted,installedBounds};
}

export function frontLayout(group, policy = group.fronts?.fitPolicy, caseStock=45/64) {
  const f = group.fronts;
  if (!f) return null;
  const band = f.band === "custom" ? f.measured : bandPresets[f.band];
  if (![group.w,group.h,f.gap,f.perimeter,band].every(validInches)) return { error: "Enter valid opening, gap and banding dimensions." };
  const settings = baySettings(group);
  if (settings.some(b => !["door","drawers","open"].includes(b.kind) || (b.width != null && !validInches(b.width))
      || !Array.isArray(b.heights) || b.heights.length < 1 || b.heights.length > 20 || !b.heights.every(h => h === null || validInches(h))))
    return { error: "Check the cabinet front widths and row heights." };
  const gap = f.gap * 64, edge = f.perimeter * 64;
  const measured = measuredWidths(group);
  if (measured?.error) return measured;
  // Split a reveal at each joint. For an odd tick, allocate it just once.
  const widths = measured ? measured.widths.map((w,i) => w*64 -
    (i === 0 ? edge : (Number.isInteger(gap) ? Math.ceil(gap/2) : gap/2)) -
    (i === settings.length-1 ? edge : (Number.isInteger(gap) ? Math.floor(gap/2) : gap/2))) :
    bayWidths(group.widthMode ? settings.map(b=>({...b,width:null})) : settings,
      group.w*64 - edge*2 - gap*(settings.length-1));
  if (!widths || widths.some(w => w <= 0))
    return { field:"layout", error: "Front widths and gaps must fill the opening. Leave one width on Auto or adjust the fixed widths." };
  const fullHeight = group.h*64 - 2*edge;
  if (fullHeight <= 0) return { field:"perimeter", error: "The outer gaps exceed the opening height." };
  const bays = [];
  let x = edge;
  for (const [col,b] of settings.entries()) {
    let heights = rowSizes(b, fullHeight, gap, band*64, edge);
    if (!heights && hasFaceMeasurements(b)) return {col, error:`Cabinet ${col+1}: the measured faces and seams do not fit. Check the measurements or clear a lock.`};
    if (!heights) return { field:"rows", col, error: `Cabinet ${col+1}: the opening, gaps and stock cannot accommodate this many faces.` };
    if (b.kind !== "open" && Math.min(widths[col], ...heights) <= band*128)
      return { field:"band", col, error: `Cabinet ${col+1}: gaps or banding leave too little plywood.` };
    const fitted=fitInstalledStack(group,settings,col,heights,caseStock,band);
    if(!fitted) return {col,error:`Cabinet ${col+1}: the installed box does not fit behind the measured fronts. Review the drawer elevation, side height and measured seams.`};
    heights=fitted.rows;
    const caseWidth = measured ? measured.widths[col] : !group.widthMode && f.fitCases ? (widths[col] + (col === 0 ? edge : gap/2) +
      (col === settings.length-1 ? edge : gap/2))/64 : cabinetWidthAt(group,col);
    const unused = b.distribution === "same" && b.kind === "drawers"
      ? fullHeight - heights.reduce((a,h) => a+h,0) - gap*(heights.length-1) : 0;
    bays.push({ ...b, installedBounds:fitted.installedBounds, extraBottom:unused/64, x:x/64, w:widths[col]/64, caseWidth, rows:heights.map(h => h/64) });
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
      faces.push({ id, col, row, exposed:b.kind==="drawers" && group.boxPlan?.bays?.[col]?.separateFaces===false, x:b.x, y:ys[col], w:b.w, h, cutW:b.w-2*band, cutH:h-2*band });
      ys[col] += h + f.gap;
    }
  }
  const exact = {faces,bays,band};
  const step = inchSteps.includes(f.increment) ? 64 / f.increment : 0;
  return step ? resolveFrontPrecision(group,exact,step,policy === "clearance" ? "clearance" : "gaps",measured) : exact;
}

export function facesToCut(layout, scope) {
  if (!layout?.faces || scope === "boxes") return [];
  return layout.faces.filter(face => !face.exposed && (scope !== "drawers" || layout.bays[face.col].kind === "drawers"));
}
