import assert from "node:assert/strict";
import test from "node:test";
import {
  band,
  cabinetFrame,
  caseLayout,
  depth,
  drawerPlan,
  frontLayout,
  profileHeight,
  stock,
} from "../planner/layout.js";
import { framePanels } from "../planner/parts.js";
import {
  corners,
  mesh,
  modelCamera,
  placePart,
  reviewParts,
  stride,
} from "../planner/review-model.js";

function assembly(settings = {}) {
  const cabinets = [
    { type: "Door" },
    { type: "Drawers", count: 3 },
    { type: "Drawers", count: 3 },
  ];
  const cases = caseLayout("Identical widths", 16, ["", "", ""]);
  cases.frames = cabinets.map((c, i) =>
    cabinetFrame(c, cases.widths[i], 1 / 8),
  );
  const layouts = cabinets.map((c, i) => frontLayout(c, i, cases.widths, 16));
  const builds = cabinets.map((c, i) =>
    c.count
      ? drawerPlan(i, cases, layouts[i], 16, profileHeight, settings)
      : {},
  );
  return reviewParts(cases, cabinets, layouts, builds);
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + " ≠ " + b);

test("every 3D board follows the cut list, accounting for stock, grain and applied edging", () => {
  const parts = assembly();
  assert.equal(parts.length, 52);
  assert.equal(new Set(parts.map((p) => p.key)).size, parts.length);
  for (const { cut, size, grain, ply, face } of parts) {
    const edging = face ? 2 * band : 0;
    near(size[grain], cut.along + edging);
    near(size[3 - grain - ply], cut.across + edging);
    near(size[ply], cut.t);
    assert.equal(parts.filter((p) => p.cut.code === cut.code).length, cut.qty);
  }
  const selected = parts.find((p) => p.key === "1/0/Drawer face");
  assert.equal(selected.cut.code, "C2-04");
  assert.equal(selected.cut.across, 4 + 3 / 8);
  assert.equal(selected.size[2], 4 + 1 / 2);
});

test("drawers move as a unit, doors hinge at the outside corner and the complete exploded model fits", () => {
  const parts = assembly();
  const drawer = parts.filter((p) => p.drawer === "1-0");
  assert.equal(drawer.length, 6);
  for (const piece of drawer)
    near(placePart(piece, 1, 0, 0)[1] - piece.center[1], -drawer[0].travel);
  const door = parts.find((p) => p.door);
  const closed = corners(door.size, placePart(door, 0, 0, 0));
  const open = corners(door.size, placePart(door, 1, 0, 0));
  open[0].forEach((n, i) => near(n, closed[0][i]));
  near(open[1][1], open[0][1] - door.size[0]);
  const poses = [];
  for (const p of parts) poses[p.index] = placePart(p, 1, 1, 0);
  const camera = modelCamera(
    parts,
    poses,
    { yaw: 0.5, pitch: 0.45, panX: 0, panY: 0, zoom: 1 },
    320,
    280,
  );
  for (const p of parts) {
    for (const corner of corners(p.size, poses[p.index])) {
      const [x, y] = camera.project(corner);
      assert.ok(x > 0 && x < 320 && y > 0 && y < 280);
    }
    assert.deepEqual(placePart(p, 0, 0, 0).slice(0, 3), p.center);
  }
});

test("the 3D frame uses the selected back independently from the top", () => {
  const panels = (frame) => framePanels(cabinetFrame({ frame }, 24, 1 / 8));
  assert.equal(panels({}).back.length, 0);
  const rails = panels({ back: "rails", backWidth: "3 1/2", top: "panel" });
  assert.equal(rails.tops.length, 1);
  assert.equal(rails.back.length, 2);
  for (const b of rails.back)
    assert.deepEqual(b.bounds.slice(3), [24 - 2 * stock, stock, 3.5]);
  const inset = panels({
    back: "full",
    fit: "inset",
    thickness: "3/4",
    setback: "1/4",
  });
  near(inset.back[0].bounds[1], depth - 1);
  near(inset.floor.bounds[4], depth - 1);
  near(inset.sides[0].bounds[4], depth);
});

test("locking rabbets preserve the mating outline and the groove shoulders at the captured bottom", () => {
  for (const lip of [0, 1 / 4]) {
    const parts = assembly({
      joint: "rabbet",
      lip,
      groove: 3 / 8,
      bottomStock: 1 / 4,
    });
    const side = parts.find((p) => p.key === "1/0/Box left");
    const bottom = parts.find((p) => p.key === "1/0/Box bottom");
    for (const end of parts.filter((p) => p.outline && p.ply === 1)) {
      near(end.size[0], end.cut.along);
      near(end.cut.along, end.row.outer);
    }
    near(side.size[1], 18 - 2 * lip);
    const data = mesh([side]);
    assert.equal(data.length % (stride * 3), 0);
    assert.ok(data.every(Number.isFinite));
    const vertices = Array.from({ length: data.length / stride }, (_, i) => {
      const [x, y, z] = data.subarray(i * stride, i * stride + 3);
      return [x + stock / 2, y + side.size[1] / 2, z + side.center[2]];
    });
    const top = vertices.filter(
      (v) => Math.abs(v[2] - side.bounds[2] - side.size[2]) < 1e-5,
    );
    for (const [x, y] of side.outline)
      assert.ok(
        top.some((v) => Math.abs(v[0] - x) < 1e-5 && Math.abs(v[1] - y) < 1e-5),
      );
    for (const z of [bottom.bounds[2], bottom.bounds[2] + bottom.size[2]]) {
      assert.ok(
        vertices.some(
          (v) =>
            Math.abs(v[0] - (stock - 3 / 8)) < 1e-5 &&
            Math.abs(v[2] - z) < 1e-5,
        ),
      );
    }
  }
});
