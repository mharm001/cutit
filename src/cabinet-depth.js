// The calculator treats nominal 3/4″ plywood, including undersized stock,
// as a panel between the sides. Thinner panels cover the rear edges.
export const defaultBackFit = (thickness) =>
  thickness >= 0.7 ? "inset" : "applied";

// Rear stringers stand on the floor. Only a full panel shortens the deck.
export function cabinetDepths(depth, back, thickness, setback = 0) {
  const clearDepth = back === "none" ? depth : depth - thickness - setback;
  return {
    clearDepth,
    sideDepth: back === "applied" ? clearDepth : depth,
    deckDepth: back === "rails" ? depth : clearDepth,
  };
}
