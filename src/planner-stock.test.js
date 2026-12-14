import test from "node:test";
import assert from "node:assert/strict";
import { boxDefaults, fitsTandemWall } from "./box-planner.js";
import { MM, nominalThickness } from "./shop-measure.js";
import {
  drawerStock,
  materialKey,
  packStock,
  projectStock,
  sheetStock,
  validScraps,
} from "../planner/stock.js";
import {
  defaultFinishes,
  finishes,
  finishUniforms,
  setFinishes,
  validFinishes,
} from "../planner/finishes.js";
import {
  cabinetFrame,
  caseLayout,
  caseSize,
  drawerPlan,
  frontLayout,
  profileHeight,
  profileSpec,
} from "../planner/layout.js";
import { pieceGroups } from "../planner/parts.js";

test("inch summaries preserve a metric sizing grid and show tiny positive gaps", () => {
  const cases = caseLayout("Identical widths", MM, ["", "", ""]);
  assert.equal(cases.widths[0], 506 / MM);
  assert.equal(caseSize(cases.widths[0], cases.precision), "≈19 59/64″");
  assert.equal(caseSize(7 / 1016, cases.precision, true), "<1/64″ (0.175 mm)");
  assert.equal(caseSize(0, cases.precision, true), "0″");
  assert.equal(caseSize(7 / 24, 0), "7/24″");
});

test("nominal size is a buying label, and project measurements resolve independently", () => {
  const sheets = projectStock("45/64", "", {});
  assert.deepEqual(sheets.wall, {
    nominal: 3 / 4,
    actual: 45 / 64,
    estimate: false,
  });
  assert.equal(sheets.stock, sheets.wall);
  assert.equal(sheets.front, sheets.wall);
  assert.deepEqual(sheets.bottomStock, {
    nominal: 1 / 2,
    actual: 1 / 2,
    estimate: true,
  });
  assert.equal(boxDefaults().bottomStock, 1 / 2);
  assert.deepEqual(sheetStock("1/2", 1 / 2), {
    nominal: 1 / 2,
    actual: 1 / 2,
    estimate: false,
  });
  assert.equal(nominalThickness(18 / MM), 3 / 4);
  assert.equal(nominalThickness(12 / MM), 1 / 2);
  assert.equal(nominalThickness(11 / 64), 11 / 64);
  assert.ok(Number.isNaN(sheetStock("1/", 1 / 2, sheets.wall).actual));
  assert.equal(sheetStock("0", 1 / 2, sheets.wall).actual, 0);
  const measured = projectStock("23/32", "45/64", {
    bottomStock: "31/64",
    stock: "15/32",
  });
  const local = drawerStock({ stockNominal: 3 / 4, stock: "11/16" }, measured);
  assert.equal(local.bottomStock, measured.bottomStock);
  assert.equal(local.stock.actual, 11 / 16);
  assert.equal(measured.stock.actual, 15 / 32);
  assert.equal(measured.front.actual, 45 / 64);
  assert.equal(measured.wall.actual, 23 / 32);
  assert.notEqual(
    materialKey({ t: 15 / 32, nominal: 1 / 2 }),
    materialKey({ t: 31 / 64, nominal: 1 / 2 }),
  );
  assert.equal(
    materialKey({ t: 31 / 64, nominal: 1 / 2 }),
    materialKey({ t: ((31 / 64) * MM) / MM, nominal: 1 / 2 }),
  );
});

test("a groove follows the measured bottom, while its depth alone controls the panel footprint", () => {
  const cab = {
    type: "Drawers",
    count: 3,
    frame: { back: "full", thickness: "7/32", nominal: 1 / 4 },
  };
  const cases = caseLayout("Identical widths", 16, ["", "", ""]);
  cases.frames = [cabinetFrame(cab, cases.widths[0], 1 / 8)];
  const layout = frontLayout(cab, 0, cases.widths, 16);
  const build = (bottomStock, groove) => {
    cases.plywood = projectStock("45/64", "", { bottomStock });
    const sheets = drawerStock({}, cases.plywood);
    const data = drawerPlan(0, cases, layout, 16, profileHeight, {
      stock: sheets.stock.actual,
      bottomStock: sheets.bottomStock.actual,
      sheets,
      groove,
    });
    return {
      plan: data.plan,
      parts: pieceGroups(cases, [layout], [data], cab, 0),
    };
  };
  const a = build("31/64", 5 / 16),
    b = build("15/32", 5 / 16),
    c = build("31/64", 1 / 4);
  const bottom = (build) => build.parts.find((p) => p.use === "Drawer bottoms");
  const walls = a.parts.filter((p) => p.use === "Drawer walls");
  assert.equal(
    walls.reduce((n, p) => n + p.qty, 0),
    12,
  );
  assert.equal(a.parts.find((p) => p.use === "Backs").t, 7 / 32);
  assert.ok(walls.every((p) => p.t === 45 / 64 && p.nominal === 3 / 4));
  assert.equal(bottom(a).nominal, 1 / 2);
  assert.equal(bottom(a).t, 31 / 64);
  assert.equal(bottom(b).t, 15 / 32);
  for (const axis of ["along", "across"]) {
    assert.equal(bottom(a)[axis], bottom(b)[axis]);
    assert.equal(bottom(a)[axis] - bottom(c)[axis], 1 / 8);
  }
  assert.equal(
    b.plan.schedule[0].insideHeight - a.plan.schedule[0].insideHeight,
    1 / 64,
  );
});

test("TANDEM fit uses actual side thickness and a profile reference for every runner", () => {
  assert.equal(fitsTandemWall("563H", 45 / 64), false);
  assert.equal(fitsTandemWall("563F", 45 / 64), true);
  assert.equal(fitsTandemWall("563H", 16 / MM), true);
  assert.equal(fitsTandemWall("563H", 41 / 64), false);
  assert.equal(fitsTandemWall("563H", 31 / 64), true);
  assert.equal(fitsTandemWall("563F", 31 / 64), false);
  for (const slide of ["563H", "563F"]) {
    for (const length of [9, 12, 15, 18, 21])
      assert.ok(profileSpec(slide, length).includes(slide.toLowerCase()));
    assert.equal(profileSpec(slide, 24), undefined);
  }
});

test("studio finish channels remain independent, reject invalid imports and remove grain for paint", () => {
  const walnut = [...finishUniforms.slice(4, 8)];
  assert.ok(validFinishes(undefined));
  for (const value of [
    null,
    {},
    [],
    { ...defaultFinishes, fronts: "constructor" },
    { ...defaultFinishes, cabinets: "#aaZcca" },
  ])
    assert.ok(!validFinishes(value));
  const custom = { fronts: "#1111FF", drawers: "Maple", cabinets: "Plywood" };
  assert.ok(validFinishes(custom));
  setFinishes(custom);
  assert.equal(finishes.fronts, "#1111ff");
  assert.equal(finishUniforms[6], 1);
  assert.equal(finishUniforms[7], 0);
  assert.ok(finishUniforms[3] > 0 && finishUniforms[11] > 0);
  setFinishes();
  assert.deepEqual([...finishUniforms.slice(4, 8)], walnut);
  assert.deepEqual(finishes, defaultFinishes);
});

test("offcuts follow grain, match both stock readings, and can only be allocated once across a batch", () => {
  const board = { t: 45 / 64, nominal: 3 / 4 };
  const piece = { ...board, w: 30.25, h: 20.25, id: 1 };
  const scraps = [
    piece,
    { ...piece, id: 2, planned: true },
    { ...piece, id: 3, t: 46 / 64 },
    { ...piece, id: 4, nominal: 5 / 8 },
    { ...piece, id: 5, w: 20.25, h: 30.25 },
    { ...piece, id: 6, h: 20.25 - 1 / 64 },
  ];
  const panels = [{ crossDim: 30, ripDim: 20 }];
  const plan = packStock(panels, materialKey(board), scraps, 1 / 8, 1 / 8, 20);
  assert.deepEqual(
    plan.map((s) => [s.scrapId, s.copies, s.cuts]),
    [
      [1, 1, 4],
      [undefined, 19, 6],
    ],
  );
  assert.equal(
    plan.reduce((n, s) => n + s.panels.length * s.copies, 0),
    20,
  );
  assert.equal(scraps.length, 6);
});

test("an oversized part can use a matching long remnant, never a second copy of that remnant", () => {
  const piece = { id: 1, t: 45 / 64, nominal: 3 / 4, w: 108, h: 24 };
  const panels = [{ crossDim: 104, ripDim: 20 }];
  const plan = (n) =>
    packStock(panels, materialKey(piece), [piece], 1 / 8, 1 / 8, n);
  assert.equal(plan(1)[0].scrapId, 1);
  assert.equal(plan(2), null);
});

test("a project cannot import duplicate pieces, impossible dimensions or invalid inventory state", () => {
  const piece = { id: 1, w: 48, h: 43, t: 45 / 64, nominal: 3 / 4 };
  assert.equal(
    validScraps([
      { ...piece, reserved: true },
      { ...piece, id: 2, planned: true, parent: 1 },
    ]),
    true,
  );
  for (const item of [
    null,
    { w: -1 },
    { h: Infinity },
    { t: 0 },
    { nominal: "3/4" },
    { planned: "false" },
    { squared: 1 },
    { planned: true, reserved: true },
    { planned: true, id: 2, parent: 1 },
    { parent: 1 },
    { id: 1.1 },
  ]) {
    assert.equal(validScraps([item && { ...piece, ...item }]), false);
  }
  assert.equal(validScraps([piece, piece]), false);
  assert.equal(
    validScraps(
      Array(501)
        .fill(piece)
        .map((s, i) => ({ ...s, id: i + 1 })),
    ),
    false,
  );
});

test("an already squared leftover fits without trimming it twice", () => {
  const piece = { id: 1, t: 45 / 64, nominal: 3 / 4, w: 30, h: 20 };
  const panels = [{ crossDim: 30, ripDim: 20 }];
  const plan = (squared) =>
    packStock(
      panels,
      materialKey(piece),
      [{ ...piece, squared }],
      1 / 8,
      1 / 8,
      1,
    )[0];
  assert.equal(plan(false).isScrap, undefined);
  assert.equal(plan(true).scrapId, 1);
  assert.equal(plan(true).edgeTrim, 0);
  assert.equal(plan(true).cuts, 0);
});
