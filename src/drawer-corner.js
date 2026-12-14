export function rabbetCutNote({ lip }) {
  return (
    "Cut the front and back to the outside box width. " +
    (lip ? "Each side stops at the lip." : "Sides run the full box depth.") +
    " Check your cutter’s allowance on scrap before cutting the blanks."
  );
}

// Plan view from the outside corner to the inside corner. The steps are schematic.
export function lockingSeam(wall, lip) {
  return [
    [0, 0],
    [2, 2],
    [2, 5],
    [4, 5],
    [4, 3],
    [6, 3],
    [6, 6],
    [8, 8],
  ].map(([x, y]) => [(wall * x) / 8, lip + ((wall - lip) * y) / 8]);
}

export function rectangle(x, y, w, d) {
  const top = [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d],
  ];
  return { top, front: [top[0], top[1]], side: [top[1], top[2]] };
}

// Each seam is shared by its two boards. Only exterior and inside faces
// are exposed vertically, never the cut edges inside the joint.
export function drawerWalls(w, d, { stock: t, joint, lip = 0 }) {
  if (joint !== "rabbet")
    return {
      front: rectangle(t, 0, w - 2 * t, t),
      back: rectangle(t, d - t, w - 2 * t, t),
      left: rectangle(0, 0, t, d),
      right: rectangle(w - t, 0, t, d),
    };
  const left = lockingSeam(t, lip);
  const right = left.map(([x, y]) => [w - x, y]);
  const rear = ([x, y]) => [x, d - y];
  const end = [...right, ...left.slice().reverse()];
  if (lip) end.push([0, 0], [w, 0]);
  const side = (seam) => [...seam, ...seam.map(rear).reverse()];
  return {
    front: {
      top: end,
      front: [
        [0, 0],
        [w, 0],
      ],
      side: lip && [
        [w, 0],
        [w, lip],
      ],
    },
    back: {
      top: end.map(rear),
      front: [
        [t, d - t],
        [w - t, d - t],
      ],
      side: lip && [
        [w, d - lip],
        [w, d],
      ],
    },
    left: {
      top: side(left),
      side: [
        [t, t],
        [t, d - t],
      ],
    },
    right: {
      top: side(right),
      side: [
        [w, lip],
        [w, d - lip],
      ],
    },
  };
}

export function boardFaces({ front, side, top }, z, h) {
  const vertical = (edge) =>
    edge && [
      [...edge[0], z],
      [...edge[1], z],
      [...edge[1], z + h],
      [...edge[0], z + h],
    ];
  return [vertical(front), vertical(side), top.map((p) => [...p, z + h])];
}
