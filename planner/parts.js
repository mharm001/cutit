import { drawerWalls } from "../src/drawer-corner.js";
import { nominalThickness } from "../src/shop-measure.js";
import {
  band,
  frontStock,
  gap,
  hasFace,
  height,
  rowName,
  stock,
} from "./layout.js";

// Bounds are [left, front, bottom, width, depth, height] in inches.
// Grain and the direction to pull a board use the same x, y, z axes as the drawings.
const board = (name, bounds, grain, pull) => ({ name, bounds, grain, pull });

export function framePanels(f) {
  const {
    clear: w,
    deckDepth: d,
    sideDepth,
    clearDepth,
    thickness: t,
    backWidth: r,
    topWidth: a,
  } = f;
  const side = [0, 0, stock, sideDepth, height];
  const back = [];
  if (f.back === "rails") {
    const rail = [w, t, r];
    back.push(
      board(
        "Lower back stringer",
        [stock, clearDepth, stock, ...rail],
        0,
        [0, 1, 0],
      ),
      board(
        "Upper back stringer",
        [stock, clearDepth, height - stock - r, ...rail],
        0,
        [0, 1, 0],
      ),
    );
  } else if (f.backHeight) {
    const inset = f.back === "inset" ? stock : 0;
    back.push(
      board(
        inset ? "Recessed back" : "Applied back",
        [inset, clearDepth, 0, w + 2 * (stock - inset), t, f.backHeight],
        0,
        [0, 1, 0],
      ),
    );
  }
  const top = [height - stock, w, a || d, stock];
  const tops = [
    board(
      a ? "Front top stringer" : "Full top",
      [stock, 0, ...top],
      0,
      [0, 0, 1],
    ),
  ];
  if (a)
    tops.push(board("Rear top stringer", [stock, d - a, ...top], 0, [0, 0, 1]));
  return {
    sides: [
      board("Left side", [0, ...side], 2, [-1, 0, 0]),
      board("Right side", [w + stock, ...side], 2, [1, 0, 0]),
    ],
    floor: board("Cabinet floor", [stock, 0, 0, w, d, stock], 0, [0, 0, -1]),
    tops,
    back,
  };
}

export function frontPositions(front) {
  let top = height - gap - front.extra;
  return front.heights.map((h, r) => {
    const z = top - h;
    top = z - gap;
    return { z, h, r };
  });
}

// Heights are relative to the inside floor, from the top gap down.
export function boxGaps(plan) {
  const gaps = [];
  let upper = plan.opening.height;
  for (const row of [...plan.schedule].reverse()) {
    gaps.push({ upper, lower: row.seat + row.height });
    upper = row.seat;
  }
  gaps.push({ upper, lower: 0 });
  return gaps;
}

export function shopParts(scope) {
  const all = scope === "all";
  return {
    cabinets: all || scope === "cabinets",
    boxes: all || scope === "boxes",
    Door: all || scope === "fronts",
    Drawers: all || scope === "fronts" || scope === "drawers",
  };
}

// Each cut line owns its physical boards, including both members of a pair.
// Width and length describe the cut blank. Bounds describe the assembled part.
export function pieceGroups(cases, layouts, builds, cab, i) {
  const face = layouts[i],
    plan = builds[i]?.plan,
    w = cases.widths[i],
    frame = cases.frames[i];
  const panels = framePanels(frame);
  const parts = [];
  function part(
    category,
    name,
    boards,
    width,
    length,
    t,
    axes = ["Width", "Height"],
    grainAlongSecond = false,
    row = null,
  ) {
    parts.push({
      category,
      name,
      qty: boards.length,
      boards,
      width,
      length,
      t,
      axes,
      grainAlongSecond,
      row,
    });
  }
  part(
    "cabinets",
    "Cabinet sides",
    panels.sides,
    frame.sideDepth,
    height,
    stock,
    ["Depth", "Height"],
    true,
  );
  part(
    "cabinets",
    "Cabinet floor",
    [panels.floor],
    frame.clear,
    frame.deckDepth,
    stock,
    ["Width", "Depth"],
  );
  if (frame.top === "panel")
    part(
      "cabinets",
      "Full top",
      panels.tops,
      frame.clear,
      frame.deckDepth,
      stock,
      ["Width", "Depth"],
    );
  else
    part(
      "cabinets",
      "Top stringers",
      panels.tops,
      frame.clear,
      frame.topWidth,
      stock,
      ["Length", "Width"],
    );
  if (frame.back === "rails")
    part(
      "cabinets",
      "Back stringers",
      panels.back,
      frame.clear,
      frame.backWidth,
      stock,
      ["Length", "Width"],
    );
  else if (panels.back.length)
    part(
      "cabinets",
      panels.back[0].name,
      panels.back,
      frame.back === "inset" ? frame.clear : w,
      frame.backHeight,
      frame.thickness,
    );
  if (hasFace(cab) && face.heights) {
    for (const { z, h, r } of frontPositions(face)) {
      const door = cab.type === "Door";
      const panel = board(
        door ? "Door" : "Drawer face",
        [face.leftInset, -frontStock, z, face.width, frontStock, h],
        0,
        [0, -1, 0],
      );
      part(
        cab.type,
        door ? "Door front" : rowName(r) + " · decorative front",
        [panel],
        face.width - 2 * band,
        h - 2 * band,
        frontStock,
        undefined,
        false,
        door ? null : r,
      );
    }
  }
  if (plan) {
    const spec = plan.construction;
    for (const row of [...plan.schedule].reverse()) {
      const prefix = row.face.id + " · ",
        r = row.face.row;
      const left = (w - row.outer) / 2,
        base = plan.opening.floor + row.seat;
      const walls = drawerWalls(row.outer, row.length, spec);
      const wall = (name, grain, pull) => {
        const points = walls[name].top;
        const xs = points.map((p) => p[0]),
          ys = points.map((p) => p[1]);
        const x = Math.min(...xs),
          y = Math.min(...ys);
        return {
          ...board(
            "Box " + name,
            [
              left + x,
              y,
              base,
              Math.max(...xs) - x,
              Math.max(...ys) - y,
              row.height,
            ],
            grain,
            pull,
          ),
          outline: points.map(([u, v]) => [u - x, v - y]),
          groove: spec.groove,
          recess: row.panelUnderside - row.seat,
          bottom: spec.bottomStock,
        };
      };
      part(
        "boxes",
        prefix + "box front & back",
        [wall("front", 0, [0, -1, 0]), wall("back", 0, [0, 1, 0])],
        row.parts[2][2],
        row.height,
        spec.stock,
        undefined,
        false,
        r,
      );
      part(
        "boxes",
        prefix + "box sides",
        [wall("left", 1, [-1, 0, 0]), wall("right", 1, [1, 0, 0])],
        row.parts[0][2],
        row.height,
        spec.stock,
        ["Length", "Height"],
        false,
        r,
      );
      const [, bw, bd] = row.parts[4];
      const bottom = board(
        "Box bottom",
        [
          (w - bw) / 2,
          (row.length - bd) / 2,
          plan.opening.floor + row.panelUnderside,
          bw,
          bd,
          spec.bottomStock,
        ],
        1,
        [0, 0, -1],
      );
      part(
        "boxes",
        prefix + "box bottom",
        [bottom],
        bw,
        bd,
        spec.bottomStock,
        ["Width", "Depth"],
        true,
        r,
      );
    }
  }
  return parts.map((p, j) => {
    // All shop views read along the grain first, including axes on tape guides.
    const kind = p.name
      .replace(/^Drawer \d+ · /, "")
      .replace("decorative front", "Drawer face")
      .replace("box ", "Drawer ");
    const family =
      {
        "Cabinet sides": "Sides",
        "Cabinet floor": "Floor & top",
        "Full top": "Floor & top",
        "Top stringers": "Stringers",
        "Back stringers": "Stringers",
        "Door front": "Doors & faces",
        "Drawer face": "Doors & faces",
        "Recessed back": "Backs",
        "Applied back": "Backs",
      }[kind] ?? "Drawer boxes";
    const box = plan?.construction.sheets;
    const [use, sheet] =
      family === "Drawer boxes"
        ? kind === "Drawer bottom"
          ? ["Drawer bottoms", box?.bottomStock]
          : ["Drawer walls", box?.stock]
        : family === "Doors & faces"
          ? ["Doors & faces", cases.plywood?.front]
          : family === "Backs"
            ? [
                "Backs",
                {
                  nominal: cab.frame?.nominal,
                  estimate: !cab.frame?.thickness,
                },
              ]
            : ["Cabinets", cases.plywood?.wall];
    return {
      ...p,
      use,
      nominal: sheet?.nominal ?? nominalThickness(p.t),
      estimate: !!sheet?.estimate,
      kind,
      family,
      color: partColors[family],
      axes: p.grainAlongSecond ? [...p.axes].reverse() : p.axes,
      along: p.grainAlongSecond ? p.length : p.width,
      across: p.grainAlongSecond ? p.width : p.length,
      code: "C" + (i + 1) + "-" + String(j + 1).padStart(2, "0"),
    };
  });
}
const partColors = {
  Sides: "#bfd9ec",
  "Floor & top": "#c3dfcf",
  Stringers: "#d3c8eb",
  "Doors & faces": "#ebbc87",
  Backs: "#ead997",
  "Drawer boxes": "#e3ded2",
};
