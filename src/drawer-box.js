import {planBoxes} from "./box-planner.js";
import { rowWeights, divideByWeight, frontLayout, fitHeights, cabinetWidthAt, measuredWidths } from "./front-layout.js";

// Butt-jointed box with full-length sides and an applied bottom.
export function drawerBox(group, stock, backStock, fullBack, col = 0, layout = frontLayout(group,undefined,stock)) {
  if (group.boxPlan) return planBoxes(group,stock,backStock,fullBack,col,layout);
  const drawer = group.drawer;
  if (!drawer) return null;
  // Older simple boxes shared one thickness with the cabinet back.
  const bottomStock = drawer.bottomStock ?? backStock;
  if (layout?.error) return { error: layout.error };
  const bay = layout?.bays[col];
  if (bay && bay.kind !== "drawers") return null;
  const measured = measuredWidths(group);
  if (measured?.error) return measured;
  const cabinetWidth = cabinetWidthAt(group,col,layout,measured);
  const width = cabinetWidth - 2*stock - 2*drawer.clearance;
  const endWidth = width - 2 * stock;
  const { depth, height } = drawer;
  const count = bay?.rows.length ?? drawer.count;
  if (![stock, bottomStock, count, depth, height, drawer.clearance, width, endWidth].every(Number.isFinite)
      || !Number.isInteger(count) || count < 1 || count > 20 || drawer.clearance < 0
      || Math.min(stock, bottomStock, endWidth, depth, height) <= 0)
    return { error: "Check box dimensions, stock thickness, and drawer count." };
  if (depth > group.d - (fullBack ? backStock : stock))
    return { error: "Shorten the drawer depth to clear the cabinet back." };
  const standaloneCustom = !bay && drawer.distribution === "custom";
  if (!standaloneCustom && count * (height + bottomStock) > group.h - 2 * stock)
    return { error: "Reduce the side height or drawer count to fit the cabinet opening." };
  const mode = bay?.distribution ?? drawer.distribution;
  const weights = mode === "custom" && bay ? bay.rows : rowWeights(count, mode);
  let ticks = divideByWeight(Math.round(height * count * 16), weights);
  if (standaloneCustom) {
    const requested = Array.from({length:count}, (_,i) => drawer.targets?.[i] ?? height);
    if (!requested.every(h => Number.isFinite(h) && h >= 0)) return { error:"Check the requested side heights." };
    const capacity = Math.floor((group.h - 2*stock - count*bottomStock)*16);
    ticks = fitHeights(requested.map(h => Math.round(h*16)), Math.min(capacity, Math.round(height*count*16)), 1, 48*16);
    if (!ticks) return { error:"The opening cannot accommodate this many drawer boxes." };
  }
  const heights = ticks.map(t => t/16);
  if (Math.min(...heights) <= 0) return { error: "Use fewer rows or increase the average side height." };
  const sumWeights = weights.reduce((a,b) => a+b,0);
  const rowCapacity = bay ? layout.faces.filter(face => face.col === col).map(face =>
    Math.min(group.h-stock, face.y+face.h) - Math.max(stock, face.y)) :
    weights.map(weight => (group.h-2*stock)*weight/sumWeights);
  if (!standaloneCustom && heights.some((h,i) => h + bottomStock > rowCapacity[i]))
    return { error: "Reduce the average side height so each box and bottom fit its row." };
  if (width > 48 || Math.max(...heights) > 48 || depth > 96 || endWidth > 96)
    return { error: "Drawer dimensions must fit the sheet in the indicated rip direction." };
  return { width, count, heights, rows: heights.map(height => [
    ["L", height, depth, stock], ["R", height, depth, stock],
    ["F", height, endWidth, stock], ["B", height, endWidth, stock],
    ["Base", width, depth, bottomStock],
  ]) };
}
