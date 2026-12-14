import test from "node:test";
import assert from "node:assert/strict";
import { cabinetDepths, defaultBackFit } from "./cabinet-depth.js";

test("backs determine side, deck and runner depth independently", () => {
  for (const [back, t, setback, sideDepth, deckDepth, clearDepth] of [
    ["none", 0, 0, 24, 24, 24],
    ["rails", 3 / 4, 0, 24, 24, 23.25],
    ["applied", 1 / 4, 0, 23.75, 23.75, 23.75],
    ["inset", 3 / 4, 0, 24, 23.25, 23.25],
    ["inset", 3 / 4, 1 / 2, 24, 22.75, 22.75],
  ]) {
    assert.deepEqual(cabinetDepths(24, back, t, setback), {
      sideDepth,
      deckDepth,
      clearDepth,
    });
  }
  assert.equal(defaultBackFit(1 / 2), "applied");
  assert.equal(defaultBackFit(45 / 64), "inset");
});
