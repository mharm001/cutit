import { band } from "./layout.js";
import { pieceGroups } from "./parts.js";

export function reviewParts(cases, cabinets, layouts, builds) {
  const parts = [];
  let left = 0;
  cabinets.forEach((cab, cabinet) => {
    const plan = builds[cabinet]?.plan;
    const width = cases.widths[cabinet];
    for (const cut of pieceGroups(cases, layouts, builds, cab, cabinet)) {
      const row = plan?.schedule.find((s) => s.face.row === cut.row);
      const isBox = cut.category === "boxes";
      const face = cut.category === "Drawers" || cut.category === "Door";
      const drawer = row ? cabinet + "-" + cut.row : null;
      for (const piece of cut.boards) {
        const size = piece.bounds.slice(3);
        const center = size.map((n, k) => n / 2 + piece.bounds[k]);
        center[0] += left;
        const ply = piece.pull.findIndex(Boolean);
        const key = cabinet + "/" + cut.row + "/" + piece.name;
        const material = face ? (band > 0 ? 2 : 1) : isBox ? 3 : 0;
        parts.push({
          ...piece,
          key,
          cut,
          cabinet,
          row,
          drawer,
          plan,
          preview: isBox ? builds[cabinet]?.proposalNote : undefined,
          width,
          ply,
          size,
          center,
          material,
          face,
          door: cut.category === "Door",
          // Additional space between the case sides leaves the box walls visible.
          spread: [
            (cabinet - (cabinets.length - 1) / 2) * 19 +
              piece.pull[0] * (isBox ? 3 : 7),
            (row ? -row.length - 6 : 0) + piece.pull[1] * (isBox ? 3 : 8),
            (row ? (plan.count - 1 - 2 * cut.row) * 3 : 0) +
              piece.pull[2] * (isBox ? 3 : 7),
          ],
          travel: row
            ? row.length * (0.36 + (0.47 * (cut.row + 1)) / plan.count)
            : 0,
          index: parts.length + 1,
        });
      }
    }
    left += width;
  });
  return parts;
}

// The transforms are presentation only. Never write them to the cut or cabinet.
export function placePart(part, open, spread, pull) {
  const [x, y, z] = part.center;
  // Rotate about the outer left edge so an open door clears the next cabinet.
  const angle = part.door ? -open * (Math.PI / 2) * (1 - spread) : 0;
  const reach = part.size[0] / 2;
  const offset = Math.max(6, Math.min(26, part.width * 0.8)) * pull;
  return [
    x +
      (Math.cos(angle) - 1) * reach -
      Math.sin(angle) * (part.size[1] / 2) +
      part.spread[0] * spread +
      part.pull[0] * offset,
    y +
      Math.sin(angle) * reach +
      (Math.cos(angle) - 1) * (part.size[1] / 2) -
      part.travel * open * (1 - spread) +
      part.spread[1] * spread +
      part.pull[1] * offset,
    z + part.spread[2] * spread + part.pull[2] * offset,
    angle,
  ];
}

export function axes(azimuth, elevation) {
  const c = Math.cos(azimuth),
    s = Math.sin(azimuth),
    v = Math.sin(elevation),
    h = Math.cos(elevation);
  return [
    [c, s, 0],
    [-s * v, c * v, h],
    [s * h, -c * h, v],
  ];
}
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function corners(size, [x, y, z, a]) {
  const points = [],
    c = Math.cos(a),
    s = Math.sin(a);
  for (let i = 0; i < 8; i++) {
    const X = (i & 1 ? 0.5 : -0.5) * size[0],
      Y = (i & 2 ? 0.5 : -0.5) * size[1];
    points.push([
      x + c * X - s * Y,
      y + s * X + c * Y,
      z + (i & 4 ? 0.5 : -0.5) * size[2],
    ]);
  }
  return points;
}

export function viewBounds(parts, poses, axes) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  let ground = Infinity;
  for (const part of parts) {
    const pose = poses[part.index];
    const [x, y, z] = part.size;
    const a = pose[3],
      c = Math.cos(a),
      s = Math.sin(a);
    ground = Math.min(ground, pose[2] - z / 2);
    for (let i = 0; i < 3; i++) {
      const axis = axes[i];
      const mid = dot(axis, pose);
      const half =
        (Math.abs(axis[0] * c + axis[1] * s) * x +
          Math.abs(-axis[0] * s + axis[1] * c) * y +
          Math.abs(axis[2]) * z) /
        2;
      lo[i] = Math.min(lo[i], mid - half);
      hi[i] = Math.max(hi[i], mid + half);
    }
  }
  const center = axes.map((_, j) =>
    axes.reduce((sum, axis, i) => sum + (axis[j] * (lo[i] + hi[i])) / 2, 0),
  );
  return { center, span: hi.map((n, k) => n - lo[k]), ground };
}

export function modelCamera(parts, poses, state, width, heightPx, gutter = 0) {
  const basis = axes(state.yaw, state.pitch);
  const { center, span, ground } = viewBounds(parts, poses, basis);
  const margin = Math.min(53, width * 0.105, heightPx * 0.14);
  const fit = Math.min(
    Math.max(1, width - 2 * margin - gutter) / span[0],
    (heightPx - 2 * margin) / span[1],
  );
  const scale = fit * state.zoom;
  const focus = center.map(
    (n, i) =>
      n -
      (basis[0][i] * (state.panX - gutter / 2) - basis[1][i] * state.panY) /
        scale,
  );
  const far = Math.max(...span, 1) * 1.25;
  const project = (p) => [
    width / 2 + scale * (dot(p, basis[0]) - dot(focus, basis[0])),
    heightPx / 2 - scale * (dot(p, basis[1]) - dot(focus, basis[1])),
  ];
  return { basis, scale, focus, far, ground, project, width, height: heightPx };
}

// Ear clipping keeps the undercuts in a locking rabbet when viewed from above or below.
function triangulate(poly) {
  const cross = (a, b, c) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const ring = poly.slice(),
    triangles = [];
  while (ring.length > 2) {
    const i = ring.findIndex((b, i) => {
      const a = ring[(i + ring.length - 1) % ring.length],
        c = ring[(i + 1) % ring.length];
      if (cross(a, b, c) <= 0) return false;
      return !ring.some(
        (p) =>
          p !== a &&
          p !== b &&
          p !== c &&
          cross(a, b, p) >= 0 &&
          cross(b, c, p) >= 0 &&
          cross(c, a, p) >= 0,
      );
    });
    if (i === -1) break;
    triangles.push([
      ring[(i + ring.length - 1) % ring.length],
      ring[i],
      ring[(i + 1) % ring.length],
    ]);
    ring.splice(i, 1);
  }
  return triangles;
}

export const stride = 13;
export function mesh(parts) {
  const vertices = [];
  for (const p of parts) {
    const { size, outline, grain, ply, material, index } = p;
    const [w, d, h] = size;
    const profile = outline
      ? outline.slice()
      : [
          [0, 0],
          [w, 0],
          [w, d],
          [0, d],
        ];
    const area = profile.reduce(
      (n, [x, y], i) =>
        n +
        x * profile[(i + 1) % profile.length][1] -
        y * profile[(i + 1) % profile.length][0],
      0,
    );
    if (area < 0) profile.reverse();
    const vertex = ([x, y], z, n) =>
      vertices.push(
        x - w / 2,
        y - d / 2,
        z - h / 2,
        ...n,
        w,
        d,
        h,
        grain,
        ply,
        material,
        index,
      );
    const triangles = triangulate(profile);
    for (const tri of triangles)
      for (const xy of tri) vertex(xy, 0, [0, 0, -1]);
    for (const tri of triangles) for (const xy of tri) vertex(xy, h, [0, 0, 1]);
    function edge(a, b, lo, hi) {
      const x = b[1] - a[1],
        y = a[0] - b[0],
        length = Math.hypot(x, y);
      if (!length || hi <= lo) return;
      const normal = [x / length, y / length, 0];
      vertex(a, lo, normal);
      vertex(b, lo, normal);
      vertex(b, hi, normal);
      vertex(a, lo, normal);
      vertex(b, hi, normal);
      vertex(a, hi, normal);
    }
    // Recess the inside wall for the captured bottom. Clip each shoulder
    // against the joint so an isolated panel retains its actual profile.
    if (p.groove && p.recess + p.bottom < h) {
      const sign = p.pull[ply],
        limit = sign > 0 ? p.groove : size[ply] - p.groove;
      const distance = (a) => sign * (a[ply] - limit);
      const cross = (a, b) =>
        a.map(
          (v, i) =>
            v + ((b[i] - v) * distance(a)) / (distance(a) - distance(b)),
        );
      const low = p.recess,
        high = low + p.bottom;
      const intersections = [];
      for (let i = 0; i < profile.length; i++) {
        const a = profile[i],
          b = profile[(i + 1) % profile.length];
        edge(a, b, 0, low);
        edge(a, b, high, h);
        const inA = distance(a) >= 0,
          inB = distance(b) >= 0;
        if (inA && inB) edge(a, b, low, high);
        if (inA !== inB) {
          const hit = cross(a, b);
          intersections.push(hit);
          edge(inA ? a : hit, inB ? b : hit, low, high);
        }
      }
      intersections.sort((a, b) => a[grain] - b[grain]);
      for (let i = 1; i < intersections.length; i += 2) {
        const a = intersections[i - 1],
          b = intersections[i];
        if ((grain === 0 ? sign : -sign) > 0) edge(a, b, low, high);
        else edge(b, a, low, high);
      }
      for (const tri of triangles) {
        const clipped = [];
        for (let i = 0; i < 3; i++) {
          const a = tri[i],
            b = tri[(i + 1) % 3],
            inA = distance(a) < 0,
            inB = distance(b) < 0;
          if (inA) clipped.push(a);
          if (inA !== inB) clipped.push(cross(a, b));
        }
        for (let i = 2; i < clipped.length; i++) {
          for (const z of [low, high])
            for (const xy of [clipped[0], clipped[i - 1], clipped[i]])
              vertex(xy, z, [0, 0, z === low ? 1 : -1]);
        }
      }
    } else {
      for (let i = 0; i < profile.length; i++)
        edge(profile[i], profile[(i + 1) % profile.length], 0, h);
    }
  }
  return new Float32Array(vertices);
}
