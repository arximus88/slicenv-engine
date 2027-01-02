// SPDX-License-Identifier: AGPL-3.0-or-later
// Settings table, grid/gyroid/internal-bridge/seam/flow/gap slicing, and preview contours and infill.
import { join } from "path";
import { Print, area, check, dist, max, min, mod, pairs, range, round, same, stl, sum, type Corner, type Layer, type Point, type Triangle } from "../gcode";
import { ROOT, SUPPORT, areas, ask, box, gcode, prism, run, sliced, test, turned, type Settings } from "./scene";

/// After a change of what the engine reads, tools/settings.py writes docs/SETTINGS.md again.
test("table of settings", () => {
  const python = process.platform === "win32" ? "python" : "python3";
  const tool = join(ROOT, "tools/settings.py");
  check(Bun.spawnSync([python, "-I", tool, "--check"]).exitCode === 0, "run tools/settings.py");
});

test("slice grid", () => {
  const ell = [...box(100, 100, 0, 130, 115, 4), ...box(100, 100, 0, 115, 130, 4)];
  const disc = prism(range(64).map((i): Point => [128 + 12 * Math.cos((i / 32) * Math.PI), 128 + 12 * Math.sin((i / 32) * Math.PI)]), 4.0);
  for (const [tris, cover] of [[ell, 28.4 * 13.4 + 13.4 * 15], [disc, Math.PI * 11.2 ** 2]] as const) {
    for (const density of [15, 40]) {
      const [r, text] = sliced(stl(tris), { sparse_infill_pattern: "grid", sparse_infill_density: `${density}%` });
      check(r.code === 0 && text, r);
      const lines = new Print(text, { lazy: true }).lines
        .filter(l => l.layer === 10 && l.feature === "Sparse infill")
        .map((l): [Point, Point] => [l.a, l.b]);
      const up = sum(lines.filter(([a, b]) => Math.abs((b[0] - a[0]) - (b[1] - a[1])) < 0.01).map(([a, b]) => dist(a, b)));
      const down = sum(lines.filter(([a, b]) => Math.abs((b[0] - a[0]) + (b[1] - a[1])) < 0.01).map(([a, b]) => dist(a, b)));
      // As much each way, together as dense as it should be, and little more to join them.
      const total = sum(lines.map(([a, b]) => dist(a, b)));
      const want = (cover * density) / 100 / 0.407;
      check(0.8 < up / down && up / down < 1.25 && 0.85 < (up + down) / want && (up + down) / want < 1.15 && total < 1.4 * want, [density, up, down, total, want]);
      // Nothing is drawn twice.
      const along = lines
        .filter(([a, b]) => !(Math.abs(Math.abs(b[0] - a[0]) - Math.abs(b[1] - a[1])) < 0.01))
        .map(([a, b]): [Point, Point] => (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1]) ? [a, b] : [b, a]));
      for (let i = 0; i < along.length; i++) {
        const [a, b] = along[i]!;
        for (const [c, d] of along.slice(0, i)) {
          for (const k of [0, 1] as const) {
            const j = k === 0 ? 1 : 0;
            if (max([b, c, d].map(p => Math.abs(p[k] - a[k]))) < 0.01) {
              check(Math.min(b[j], d[j]) - Math.max(a[j], c[j]) < 0.01);
            }
          }
        }
      }
    }
  }
});

test("slice gyroid", () => {
  const ell = [...box(100, 100, 0, 130, 115, 8), ...box(100, 100, 0, 115, 130, 8)];
  for (const density of [10, 40]) {
    const [r, text] = sliced(stl(ell), { sparse_infill_pattern: "gyroid", sparse_infill_density: `${density}%`, enable_arc_fitting: "0" });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    let [z, feature, on, starts] = [0, "", false, 0];
    let pos: Point = [0, 0];
    const lines = new Map<number, [Point, Point][]>();
    for (const line of text.split("\n")) {
      if (line.startsWith("; Z_HEIGHT: ")) z = Number(line.slice(12));
      else if (line.startsWith("; FEATURE: ")) [feature, on] = [line.slice(11), false];
      else {
        const m = line.match(/^G1 X(\S+) Y(\S+)( E(\S+))?/);
        if (m) {
          const to: Point = [Number(m[1]), Number(m[2])];
          const draws = m[3] !== undefined && Number(m[4]) > 0;
          if (draws && feature === "Sparse infill") {
            if (!lines.has(z)) lines.set(z, []);
            lines.get(z)!.push([pos, to]);
            starts += on ? 0 : 1;
          }
          [pos, on] = [to, draws];
        }
      }
    }
    // On the surface, but for what goes along the walls and where two curves would touch.
    const turn = (2 * Math.PI) / ((2.4584 * 0.407 * 100) / density);
    let [total, far] = [0, 0];
    for (const [h, group] of lines) {
      for (const [a, b] of group) {
        const [x, y, w] = [((a[0] + b[0]) / 2 - 100) * turn, ((a[1] + b[1]) / 2 - 100) * turn, h * turn];
        const f = Math.sin(x) * Math.cos(y) + Math.sin(y) * Math.cos(w) + Math.sin(w) * Math.cos(x);
        const slope = Math.hypot(
          Math.cos(x) * Math.cos(y) - Math.sin(w) * Math.sin(x),
          Math.cos(y) * Math.cos(w) - Math.sin(x) * Math.sin(y),
        );
        total += dist(a, b);
        far += Math.abs(f) > 0.05 * Math.max(slope, 0.5) ? dist(a, b) : 0;
      }
    }
    const want = (((28.4 * 13.4 + 13.4 * 15) * density) / 100 / 0.407) * lines.size;
    check(0.9 < total / want && total / want < 1.35 && far < 0.3 * total, [density, total / want, far / total]);
    // Most of a layer is one path.
    check(starts < 4 * lines.size, [starts, lines.size]);
  }
});

test("slice three directions", () => {
  const ell = stl([...box(100, 100, 0, 130, 115, 9), ...box(100, 100, 0, 115, 130, 9)]);
  for (const [pattern, density] of [["triangles", 15], ["tri-hexagon", 15], ["cubic", 15], ["cubic", 40]] as [string, number][]) {
    const [r, text] = sliced(ell, { sparse_infill_pattern: pattern, sparse_infill_density: `${density}%` });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    const p = new Print(text);
    const lines = p.lines.filter(l => l.feature === "Sparse infill");
    const apart = (3 * 0.407 * 100) / density;
    const long = [0, 0, 0];
    for (const l of lines) {
      const a = mod((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI, 180);
      const way = [45, 165, 285].findIndex(n => Math.abs(mod(a - n, 180) - 90) < 0.1);
      if (way < 0 || dist(l.a, l.b) < 3) continue;
      // Where the line is, across its direction, and where the height puts it.
      const n = ((45 + 120 * way) * Math.PI) / 180;
      const z = 0.2 * (l.layer + 1);
      const shift = pattern === "cubic" ? z / Math.sqrt(2) : pattern === "triangles" ? 0 : apart / 2;
      const off = mod((l.a[0] - 100) * Math.cos(n) + (l.a[1] - 100) * Math.sin(n) - shift + apart / 2, apart) - apart / 2;
      check(Math.abs(off) < 0.07, [pattern, l.layer, way, off]);
      long[way] += dist(l.a, l.b);
    }
    const layers = new Set(lines.map(l => l.layer)).size;
    const want = (((28.4 * 13.4 + 13.4 * 15) * density) / 100 / 0.407) * layers;
    check(long.every(w => Math.abs(w / (want / 3) - 1) < 0.15), [pattern, density, want / 3, long]);
    const total = sum(lines.map(l => dist(l.a, l.b)));
    check(total / want < 1.35, [pattern, density, total / want]);
    // A bridge goes across one of the directions.
    const over = p.lines.filter(l => l.feature === "Internal Bridge" && dist(l.a, l.b) > 3);
    check(over.length > 10 && over.every(l => Math.abs(mod((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI, 180) - 45) < 0.1), [pattern, over.length]);
  }
});

test("slice three directions fill a narrow strip too", () => {
  // One set of lines goes along it. Joined only into loops, the others would leave it half empty.
  for (const pattern of ["triangles", "tri-hexagon"])
    for (const wide of [3.5, 4.5]) {
      const strip = stl(turned(box(0, 0, 0, wide, 80, 9), 45));
      const lines = new Print(gcode(strip, { sparse_infill_pattern: pattern })).lines.filter(l => l.feature === "Sparse infill");
      const layers = new Set(lines.map(l => l.layer)).size;
      const share = sum(lines.map(l => dist(l.a, l.b))) / ((((wide - 1.6) * 78.4 * 0.15) / 0.407) * layers);
      check(layers > 20 && share > 1 && share < 2, [pattern, wide, layers, share]);
    }
});

test("slice concentric", () => {
  for (const density of [15, 40]) {
    const [r, text] = sliced(stl(box(100, 100, 0, 130, 120, 4)), { sparse_infill_pattern: "concentric", sparse_infill_density: `${density}%` });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    const lines = new Print(text).lines.filter(l => l.feature === "Sparse infill");
    const apart = (0.407 * 100) / density;
    const first = Math.min(...lines.map(l => Math.min(l.a[0], l.b[0]))) - 100;
    check(first > 0.9 && first < 1.1, first);
    for (const l of lines) {
      // As far from the side of the box as a whole number of steps from the first line.
      const away = (p: Point) => Math.min(p[0] - 100, 130 - p[0], p[1] - 100, 120 - p[1]) - first;
      for (const p of [l.a, l.b]) check(Math.abs(mod(away(p) + apart / 2, apart) - apart / 2) < 0.04, [density, p]);
      check(l.a[0] === l.b[0] || l.a[1] === l.b[1], l);
    }
    const layers = new Set(lines.map(l => l.layer));
    for (const k of layers) {
      const sides = new Set(lines.filter(l => l.layer === k).map(l => `${l.a[0] === l.b[0]} ${Math.round((l.a[0] === l.b[0] ? l.a[0] : l.a[1]) * 100)}`));
      check(sides.size === 4 * Math.ceil((10 - first) / apart), [density, k, sides.size, first, apart]);
    }
  }
});

test("slice honeycomb", () => {
  for (const density of [10, 25]) {
    const [r, text] = sliced(stl(box(100, 100, 0, 140, 130, 6)), { sparse_infill_pattern: "honeycomb", sparse_infill_density: `${density}%` });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    const lines = new Print(text).lines.filter(l => l.feature === "Sparse infill");
    const layers = [...new Set(lines.map(l => l.layer))];
    const side = ((0.407 * 100) / density) * (4 / (1.5 * Math.sqrt(3)));
    const total = sum(lines.map(l => dist(l.a, l.b)));
    const want = (((38.4 * 28.4) * density) / 100 / 0.407) * layers.length;
    check(0.9 < total / want && total / want < 1.2, [density, total / want]);
    // The middle of the first cell is the corner of the box. So there is a middle every side * √3, in six directions.
    for (const i of range(-3, 8))
      for (const j of range(0, 8)) {
        const wide = side * Math.sqrt(3);
        const [x, y] = [100 + wide * (i + j / 2), 100 + (wide * j * Math.sqrt(3)) / 2];
        if (x < 101 + side || x > 139 - side || y < 101 + side || y > 129 - side) continue;
        for (const k of layers) {
          // Nothing is inside a cell, and all its sides are there.
          const near = lines.filter(l => l.layer === k).map((l): [number, Point] => {
            const [u, v] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
            const t = Math.max(0, Math.min(1, ((x - l.a[0]) * u + (y - l.a[1]) * v) / (u * u + v * v || 1)));
            return [Math.hypot(l.a[0] + u * t - x, l.a[1] + v * t - y), [l.a[0] + u * t - x, l.a[1] + v * t - y]];
          }).filter(n => n[0] < wide / 2 + 0.15);
          check(near.every(n => n[0] > wide / 2 - 0.3), [density, k, near]);
          const ways = new Set(near.map(n => mod(Math.round((Math.atan2(n[1][1], n[1][0]) * 180) / Math.PI / 60), 6)));
          check(ways.size === 6, [density, k, [...ways]]);
        }
      }
  }
});

test("slice lightning", () => {
  const cone = (r0: number, r1: number, z: number): Triangle[] => {
    const ring = (r: number, h: number) => range(60).map((i): Corner => [120 + r * Math.cos((i * Math.PI) / 30), 120 + r * Math.sin((i * Math.PI) / 30), h]);
    const [a, b] = [ring(r0, 0), ring(r1, z)];
    return range(60).flatMap((i): Triangle[] => {
      const j = (i + 1) % 60;
      return [[a[i]!, a[j]!, b[j]!], [a[i]!, b[j]!, b[i]!], [[120, 120, 0], a[j]!, a[i]!], [[120, 120, z], b[i]!, b[j]!]];
    });
  };
  const hole: Point[] = [[112, 112], [112, 118], [118, 118], [118, 112]];
  // A box, one with a hole, two heights, and walls that lean inwards and outwards.
  for (const [name, data] of Object.entries({
    box: box(100, 100, 0, 130, 130, 12),
    hole: [...box(100, 100, 0, 135, 130, 12), ...prism(hole, 12)],
    steps: [...box(100, 100, 0, 120, 130, 6), ...box(120, 100, 0, 140, 130, 12)],
    narrow: cone(18, 9, 12),
    wide: cone(9, 18, 12),
  })) {
    for (const density of [10, 25]) {
      const [r, text] = sliced(stl(data), { sparse_infill_pattern: "lightning", sparse_infill_density: `${density}%` });
      check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), name, r);
      const layers = new Map<number, { a: Point; b: Point; feature: string }[]>();
      for (const l of new Print(text).lines) layers.set(l.layer, [...(layers.get(l.layer) ?? []), l]);
      const away = (p: Point, k: number, some = (_: string) => true) => min((layers.get(k) ?? []).filter(l => some(l.feature)).map(l => {
        const [u, v] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
        const t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * u + (p[1] - l.a[1]) * v) / (u * u + v * v || 1)));
        return Math.hypot(l.a[0] + u * t - p[0], l.a[1] + v * t - p[1]);
      }));
      const reach = (0.407 * 100) / density;
      let sparse = 0;
      for (const [k, lines] of layers)
        for (const l of lines) {
          const long = dist(l.a, l.b);
          for (const i of range(Math.ceil(long / 0.5) + 1)) {
            const t = Math.min(1, (i * 0.5) / (long || 1));
            const p: Point = [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t];
            // A branch lies on the last layer, and stands out by no more than that is high. At the wall it starts half a line long, and a corner is further away.
            if (l.feature === "Sparse infill") check(away(p, k - 1) < 0.5 || [k - 1, k].some(i => away(p, i, f => f !== "Sparse infill") < 1), [name, density, k, p, away(p, k - 1)]);
            // No place under a bridge is far from a line.
            if (l.feature === "Internal Bridge") check(away(p, k - 1) < reach + 0.5 + 0.7 * reach * Math.SQRT1_2, [name, density, k, p, away(p, k - 1), reach]);
          }
          if (l.feature === "Sparse infill") sparse += long;
        }
      const grid = new Print(gcode(stl(data), { sparse_infill_density: `${density}%` })).lines.filter(l => l.feature === "Sparse infill").map(l => dist(l.a, l.b));
      check(sparse > 0 && sparse < 0.5 * sum(grid), [name, density, sparse, sum(grid)]);
    }
  }
});

test("slice names the angles of branches", () => {
  const left = (c: Settings) => JSON.parse(sliced(stl(box(100, 100, 0, 120, 120, 2)), c)[0].out).ignored;
  check(same(left({ lightning_prune_angle: "40" }), []));
  check(same(left({ sparse_infill_pattern: "lightning", lightning_prune_angle: "40", lightning_overhang_angle: "40", lightning_straightening_angle: "45" }), ["lightning_prune_angle"]));
});

test("slice goes on after empty layers", () => {
  // The way to the second box starts far under its first layer, but above everything that is there.
  new Print(gcode(stl([...box(100, 100, 0, 120, 120, 2), ...box(125, 100, 4, 145, 120, 6)]), { time_lapse_gcode: "", z_hop_types: "Auto Lift" }));
});

test("slice crosshatch", () => {
  for (const [density, high] of [[10, 20], [25, 9], [60, 4]] as Point[]) {
    const ell = [...box(100, 100, 0, 130, 115, high), ...box(100, 100, 0, 115, 130, high)];
    const [r, text] = sliced(stl(ell), { sparse_infill_pattern: "crosshatch", sparse_infill_density: `${density}%` });
    check(r.code === 0 && text && same(JSON.parse(r.out).ignored, []), r);
    const layers = new Map<number, [Point, Point][]>();
    for (const l of new Print(text).lines)
      if (l.feature === "Sparse infill") layers.set(l.layer, [...(layers.get(l.layer) ?? []), [l.a, l.b]]);
    const away = (p: Point, [a, b]: [Point, Point]) => {
      const [x, y] = [b[0] - a[0], b[1] - a[1]];
      const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1)));
      return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t);
    };
    const inside = ([x, y]: Point) => x > 102 && y > 102 && (x < 113 ? y < 128 : x < 128 && y < 113);
    let [total, free] = [0, 0];
    const straight = new Set<number>();
    for (const [k, group] of layers) {
      total += sum(group.map(([a, b]) => dist(a, b)));
      const middle = group.map(([a, b]): [Point, number, number] => [[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist(a, b), mod(round((Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI), 180)]).filter(l => inside(l[0]));
      if (new Set(middle.map(l => l[2])).size === 1) straight.add(middle[0]![2]);
      const below = layers.get(k - 1);
      if (!below) continue;
      // Each line lies on those below, as they move by no more than a layer is high.
      for (const [a, b] of group)
        for (const t of [0.2, 0.5, 0.8]) {
          const p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
          if (inside(p)) free = Math.max(free, min(below.map(l => away(p, l))));
        }
    }
    const want = (((28.4 * 13.4 + 13.4 * 15) * density) / 100 / 0.407) * layers.size;
    check(0.9 < total / want && total / want < 1.35, [density, total / want]);
    check(free < 0.3, [density, free]);
    check(same(straight, new Set([45, 135])), [density, straight]);
  }
  // The bridges over it go across its lines, whichever way those go.
  for (const [high, angle] of [[3.4, 45], [7, 135]] as Point[]) {
    const p = new Print(gcode(stl(box(100, 100, 0, 130, 130, high + 1)), { sparse_infill_pattern: "crosshatch", sparse_infill_density: "25%" }));
    const over = p.lines.filter(l => l.feature === "Internal Bridge" && dist(l.a, l.b) > 3);
    check(over.length > 20 && over.every(l => mod(round((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI), 180) === angle), [high, angle, over.length, over[0]]);
  }
});

test("slice grid goes from side to side of a strip", () => {
  // Whatever its length, its lines are one path, and not a bracket round every two of them.
  for (const long of [36, 38, 40, 42, 44]) {
    // The block only moves the lines, so that none goes along the strip.
    const strip = stl([...box(100, 100, 0, 104, 104, 2), ...turned(box(-20, 0, 0, long - 20, 4, 2), 45)]);
    const p = new Print(gcode(strip, { sparse_infill_pattern: "grid", sparse_infill_density: "15%", top_shell_layers: "0", bottom_shell_layers: "0" }));
    const sparse = p.lines.filter(l => l.layer === 5 && l.feature === "Sparse infill" && l.a[0] > 106);
    const starts = sparse.filter((l, i) => !i || dist(sparse[i - 1]!.b, l.a) > 0.01).length;
    check(sparse.length > 8 && starts === 1, [long, sparse.length, starts]);
  }
});

test("slice inner bridge", () => {
  const data = stl(box(100, 100, 0, 130, 130, 4));
  const step = 0.42 - 0.2 * (1 - Math.PI / 4);
  for (const pattern of ["line", "gyroid", "grid"]) {
    for (const [thick, flow, cross, apart] of [["1", "1", Math.PI * 0.2 ** 2, 0.45], ["0", "1.2", step * 0.2 * 1.2, step]] as const) {
      const [r, text] = sliced(data, {
        sparse_infill_pattern: pattern,
        thick_internal_bridges: thick,
        internal_bridge_flow: flow,
        internal_bridge_speed: "150%",
      });
      check(r.code === 0 && text, r);
      const p = new Print(text);
      const lines = p.lines.filter(l => l.feature === "Internal Bridge");
      // Only the first solid layer above the sparse ones, with the fan and the speed of its own.
      check(same(new Set(lines.map(l => l.layer)), new Set([16])) && same(new Set(lines.map(l => l.fan)), new Set([255])));
      const long = lines.filter(l => dist(l.a, l.b) > 3);
      check(same(new Set(long.map(l => round(l.speed, 1))), new Set([75.0])), new Set(long.map(l => l.speed)));
      check(long.every(l => Math.abs((l.feed * Math.PI * 0.875 ** 2) / dist(l.a, l.b) / (cross * 0.98) - 1) < 0.01));
      // As many as fill the place, all in one direction.
      const total = sum(lines.map(l => dist(l.a, l.b)));
      check(0.93 < (total * apart) / 28.4 ** 2 && (total * apart) / 28.4 ** 2 < 1.07, [pattern, thick, (total * apart) / 28.4 ** 2]);
      const turns = new Set(long.map(l => mod(round((Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]) * 180) / Math.PI), 180)));
      check(turns.size === 1, turns);
    }
  }
  // Nothing is sparse here, or nothing solid above it.
  check(!gcode(data, { sparse_infill_density: "100%" }).includes("Internal Bridge") && !gcode(data, { top_shell_layers: "0" }).includes("Internal Bridge"));
});

test("slice seams", () => {
  const seams = (tris: readonly Triangle[], where: string) => {
    const [r, text] = sliced(stl(tris), { seam_position: where, skirt_loops: "0" });
    check(r.code === 0 && text, r);
    const out: Point[] = [];
    let [k, feature, on] = [-1, "", false];
    let pos: Point = [0, 0];
    for (const line of text.split("\n")) {
      if (line.startsWith("; CHANGE_LAYER")) k += 1;
      else if (line.startsWith("; FEATURE: ")) [feature, on] = [line.slice(11), false];
      else {
        const m = line.match(/^G1 X(\S+) Y(\S+)( E(\S+))?/);
        if (m) {
          const draws = m[3] !== undefined && Number(m[4]) > 0;
          if (draws && !on && feature === "Outer wall" && k > 0) out.push(pos);
          [on, pos] = [draws, [Number(m[1]), Number(m[2])]];
        }
      }
    }
    return out;
  };
  const ell = [...box(100, 100, 0, 130, 115, 4), ...box(100, 100, 0, 115, 130, 4)];
  const near = (ps: Point[], q: Point) => ps.length > 0 && ps.every(p => dist(p, q) < 0.6);
  // In the inner corner, or at the back.
  check(near(seams(ell, "aligned"), [115, 115]) && near(seams(ell, "back"), [115, 130]));
  check(new Set(seams(ell, "random").map(([x, y]) => `${round(x)},${round(y)}`)).size > 10);
  // A leaning part: the seam goes with it, and does not jump.
  const disc = (dx: number) => range(64).map((i): Point => [128 + dx + 10 * Math.cos((i / 32) * Math.PI), 128 + 10 * Math.sin((i / 32) * Math.PI)]);
  const [low, high] = [disc(0), disc(4)];
  const lean: Triangle[] = range(64).flatMap(i => {
    const j = (i + 1) % 64;
    return [
      [[...low[i]!, 0], [...low[j]!, 0], [...high[j]!, 10]],
      [[...low[i]!, 0], [...high[j]!, 10], [...high[i]!, 10]],
    ];
  });
  const line = seams(lean, "aligned");
  check(line.length > 45 && pairs(line).every(([a, b]) => dist(a, b) < 1.1));
});

test("slice flow of top and bottom", () => {
  const plastic = (c: Settings = {}) => {
    const [r, text] = sliced(stl(box(100, 100, 0, 120, 120, 2)), c);
    check(r.code === 0 && text, r);
    const out: Record<string, number> = {};
    for (const l of new Print(text, { lazy: true }).lines) out[l.feature] = (out[l.feature] ?? 0) + l.feed;
    return out;
  };
  const [usual, less] = [plastic(), plastic({ top_solid_infill_flow_ratio: "0.9", bottom_solid_infill_flow_ratio: "1.1" })];
  check(Math.abs(less["Top surface"]! / usual["Top surface"]! - 0.9) < 0.01 && Math.abs(less["Bottom surface"]! / usual["Bottom surface"]! - 1.1) < 0.01);
  check(Math.abs(less["Outer wall"]! - usual["Outer wall"]!) < 0.01);
});

test("corner at the very edge", () => {
  // Rounding puts a line a micrometre outside of the model.
  const shapes: Point[][] = [
    [[1.09, 2.38], [0.31, 2.3], [0.44, 1.87]],
    [[2.45, 0.54], [1.65, 0.31], [2.11, 1.28]],
    [[2.59, 0.67], [1.31, 1.18], [1.26, 1.55]],
    [[0.86, 1.06], [1.58, 1.33], [1.81, 2.97]],
    [[1.83, 0.97], [2.91, 1.4], [1.77, 0.66]],
  ];
  for (const points of shapes) {
    const [r, got] = run(stl(prism(points, 0.6)), "--infill", "100");
    check(r.code === 0 && got && got.length > 0, [points, r.err]);
    const xs = got.flatMap(l => Object.values(l.walls).flatMap(ps => ps.flatMap(q => q.map(p => p[0]))));
    check(min(points.map(p => p[0])) - 0.01 < min(xs) && max(xs) < max(points.map(p => p[0])) + 0.01);
  }
});

test("threads do not change anything", () => {
  if (process.platform !== "linux") return;
  const pid = String(process.pid);
  const current = Bun.spawnSync(["taskset", "-pc", pid]);
  if (current.exitCode !== 0) return;
  const cores = new TextDecoder().decode(current.stdout).split(": ")[1]?.trim();
  const one = cores?.match(/\d+/)?.[0];
  if (!cores || !one) return;
  // Over two batches of layers, with a different shape on each.
  const ring = (r: number) => range(40).map((i): Point => [128 + r * Math.cos((i / 20) * Math.PI), 128 + r * Math.sin((i / 20) * Math.PI)]);
  const [low, high] = [ring(6), ring(24)];
  const cone: Triangle[] = range(40).flatMap(i => {
    const j = (i + 1) % 40;
    return [
      [[...low[i]!, 0], [...low[j]!, 0], [...high[j]!, 60]],
      [[...low[i]!, 0], [...high[j]!, 60], [...high[i]!, 60]],
    ];
  });
  const got = [];
  for (const some of [cores, one]) {
    Bun.spawnSync(["taskset", "-pc", some, pid]);
    try {
      const [r, text] = sliced(stl(cone), SUPPORT);
      const [shown, layers] = run(stl(cone), "--walls", "2", "--infill", "20");
      check(r.code === 0 && shown.code === 0 && layers, r);
      got.push([text, r.out, shown.out, layers.map(l => l.walls)]);
    } finally {
      Bun.spawnSync(["taskset", "-pc", cores, pid]);
    }
  }
  check(same(got[0], got[1]));
});

test("version", () => {
  const r = ask(["--version"]);
  check(/^slicenv-engine \d+\.\d+\.\d+ protocol 1\n$/.test(r.out) && r.code === 0);
});

test("cube keeps its place", () => {
  const [r, got] = run(stl(box(-5, 100, 0, 15, 120, 20)));
  check(r.code === 0 && got && got.length === 100);
  for (const [k, layer] of got.entries()) {
    const walls = layer.walls["Outer wall"]!;
    check(Math.abs(layer.z - 0.2 * (k + 1)) < 1e-9 && layer.height === 0.2 && walls.length === 1);
    check(Math.abs(area(walls[0]!) - 19.58 ** 2) < 0.01);
    check(same(new Set([min(walls[0]!.map(p => p[0])), max(walls[0]!.map(p => p[0]))]), new Set([-4.79, 14.79])));
  }
});

test("first layer and heights", () => {
  const [, got] = run(stl(box(0, 0, 0, 10, 10, 1)), "--first-layer", "300", "--layer", "100");
  check(got && same(got.map(g => round(g.z, 3)), [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]));
  // A layer exists only if its middle is inside the model.
  check(run(stl(box(0, 0, 0, 10, 10, 0.29)))[1]?.length === 1);
  check(run(stl(box(0, 0, 0, 10, 10, 0.31)))[1]?.length === 2);
  check(run(stl(box(0, 0, 0, 10, 10, 0.05)))[1]?.length === 0);
});

test("hole grows", () => {
  const [, got] = run(stl([...box(0, 0, 0, 20, 20, 2), ...box(5, 5, -0.0, 15, 15, 2, true)]));
  check(got);
  for (const layer of got) {
    const a = layer.walls["Outer wall"]!.map(area).sort((x, y) => x - y);
    check(a.length === 2 && Math.abs(a[0]! + 10.42 ** 2) < 0.01 && Math.abs(a[1]! - 19.58 ** 2) < 0.01);
  }
});

test("thin detail is still drawn", () => {
  const [, got] = run(stl(box(0, 0, 0, 10, 0.3, 1)));
  check(got && got.every(g => same(areas(g), [3.0])));
});

test("overlapping and touching parts join", () => {
  // A cross of two bars, 20 x 4 each: its wall has 12 corners.
  let [, got] = run(stl([...box(0, 8, 0, 20, 12, 1), ...box(8, 0, 0, 12, 20, 1)]));
  check(got && got.every(g => g.walls["Outer wall"]!.length === 1 && g.walls["Outer wall"]![0]!.length === 13));
  // Two halves of a 20 x 10 plate, with nothing, a micrometre or 0.09 mm between them, are one.
  for (const gap of [0, 0.001, 0.09]) {
    [, got] = run(stl([...box(0, 0, 0, 10, 10, 1), ...box(10 + gap, 0, 0, 20, 10, 1)]));
    check(got && got.every(g => same(areas(g), [round(19.58 * 9.58, 2)])), gap);
  }
  [, got] = run(stl([...box(0, 0, 0, 10, 10, 1), ...box(10.12, 0, 0, 20.12, 10, 1)]));
  check(got && got.every(g => areas(g).length === 2));
  // The same part twice is one part. A part inside another does not show.
  [, got] = run(stl([...box(0, 0, 0, 10, 10, 1), ...box(0, 0, 0, 10, 10, 1), ...box(3, 3, 0, 6, 6, 1)]));
  check(got && got.every(g => same(areas(g), [round(9.58 ** 2, 2)])));
});

test("thin details that touch", () => {
  // Each is rounded on its own, and the corner of one ended up a micrometre inside the other.
  const cases: Point[][][] = [
    [[[0, 1.5], [0.5, 1], [0.5, 1.86]], [[1, 1.23], [1, 1.5], [0, 0.5]]],
    [[[0, 2], [1, 1], [0.5, 2.1]], [[0.5, 1.5], [0, 1.5], [0, 1]]],
  ];
  for (const shapes of cases) {
    const [r, now] = run(stl(shapes.flatMap(p => prism(p))));
    check(r.code === 0 && now && areas(now[0]!).length > 0, r);
  }
});

test("part in a hole", () => {
  const ring = [...box(0, 0, 0, 20, 20, 1), ...box(5, 5, 0, 15, 15, 1, true)];
  let [, got] = run(stl([...ring, ...box(8, 8, 0, 12, 12, 1)]));
  check(got && got.every(g => same(areas(g), [round(-(10.42 ** 2), 2), round(3.58 ** 2, 2), round(19.58 ** 2, 2)])));
  // A part that fills the hole leaves none.
  [, got] = run(stl([...ring, ...box(4, 4, 0, 16, 16, 1)]));
  check(got && got.every(g => same(areas(g), [round(19.58 ** 2, 2)])));
});

test("neck between two plates", () => {
  const plates = (neck: number) => {
    const [a, b] = [5 - neck / 2, 5 + neck / 2];
    return stl(prism([[0, 0], [10, 0], [10, a], [20, a], [20, 0], [30, 0], [30, 10], [20, 10], [20, b], [10, b], [10, 10], [0, 10]]));
  };
  // Wide enough for a wall on each side: one loop.
  let [, got] = run(plates(1.0));
  check(got && got.every(g => areas(g).length === 1));
  // Thinner than a line: the neck is drawn round its own contour, and does not leave the model.
  [, got] = run(plates(0.3));
  check(got && got.every(g => same(areas(g), [3.0, round(9.58 ** 2, 2), round(9.58 ** 2, 2)])));
});

test("inner walls", () => {
  let [, got] = run(stl(box(0, 0, 0, 10, 10, 1)), "--walls", "3");
  check(got);
  // The second wall is a whole line from the outer one, the next ones overlap a little.
  for (const g of got) {
    check(same(areas(g), [round(9.58 ** 2, 2)]));
    const want = [0.42 + 0.42 - 0.2 * (1 - Math.PI / 4), 0.42].map(d => (9.58 - 2 * d) ** 2);
    const inner = areas(g, "Inner wall");
    check(inner.length === want.length && inner.every((a, i) => Math.abs(a - want[i]!) < 0.02));
  }
  [, got] = run(stl(box(0, 0, 0, 10, 10, 1)), "--walls", "2", "--inner-width", "450");
  check(got && got.every(g => Math.abs(areas(g, "Inner wall")[0]! - (9.58 - 0.87) ** 2) < 0.02));
  // Only as many as fit.
  [, got] = run(stl(box(0, 0, 0, 10, 2, 1)), "--walls", "50");
  check(got && got.every(g => areas(g, "Inner wall").length === 1));
  // One wall by default.
  check(run(stl(box(0, 0, 0, 10, 10, 1)))[1]!.every(g => !("Inner wall" in g.walls)));
});

test("edges that are almost parallel", () => {
  // They cross many times within a few micrometres of height, over 100 mm.
  const tops = [
    [466, 4, 99599, 9], [186, 5, 99522, 10], [407, 10, 99709, 6], [456, 7, 99747, 9],
    [950, 7, 99093, 9], [510, 8, 99351, 9], [831, 3, 99071, 9],
  ] as const;
  const [r, got] = run(stl(tops.flatMap(([a, b, c, d]) => prism([[50, -5], [c / 1000, d / 1000], [a / 1000, b / 1000]]))));
  check(r.code === 0 && got && got.every(g => areas(g).length === 3), r.err);
});

test("wall stays inside at a blunt tip", () => {
  const tip: Point[] = [[4.986, 0], [5.014, 0], [5.734, 2], [5.734, 3], [5.007, 3], [5.007, 3.2], [4.993, 3.2], [4.993, 3], [4.266, 3], [4.266, 2]];
  const [r, got] = run(stl([...prism(tip), ...box(0, -2, 0, 1, -1, 1)]), "--width", "60");
  check(r.code === 0 && got && got.every(g => min(g.walls["Outer wall"]!.flatMap(w => w.filter(([x]) => x > 2).map(([, y]) => y))) >= 0), r.err);
});

const features = (layer: Layer) => Object.keys(layer.lines).sort();

const length = (layer: Layer, feature: string) => sum((layer.lines[feature] ?? []).flatMap(p => pairs(p).map(([a, b]) => dist(a, b))));

test("no step at a dent", () => {
  // Two plates that meet at 23 degrees, with a dent of 0.07 mm: the second wall has no step there.
  const [, got] = run(stl(prism([[0, 0], [12, 0], [12, 10], [-11, 10], [-11, -4.75], [-0.03, -0.065]])), "--walls", "3");
  check(got);
  for (const wall of got[0]!.walls["Inner wall"]!) {
    for (let i = 0; i + 2 < wall.length; i++) {
      const [a, b, c] = [wall[i]!, wall[i + 1]!, wall[i + 2]!];
      const turn = Math.atan2(
        (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]),
        (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]),
      );
      check(turn > (-50 * Math.PI) / 180, [a, b, c]);
    }
  }
});

test("arm as wide as three lines", () => {
  // The second wall would go into the arm and back on the same line.
  for (const turn of [0, 12, 40, 77]) {
    for (const wide of [1.26, 1.262, 1.265, 1.268]) {
      const [s, c] = [Math.sin((turn * Math.PI) / 180), Math.cos((turn * Math.PI) / 180)];
      const shape: Point[] = [[0, 0], [10, 0], [10, 10 - wide], [20, 10 - wide], [20, 10], [0, 10]];
      const [, got] = run(stl(prism(shape.map(([x, y]): Point => [x * c - y * s, x * s + y * c]))), "--walls", "2");
      check(got && max(got[0]!.walls["Inner wall"]!.flatMap(w => w.map(([x, y]) => x * c + y * s))) < 10.5, [turn, wide]);
    }
  }
});

test("solid cube weighs what it should", () => {
  const [r, got] = run(stl(box(0, 0, 0, 20, 20, 4)), "--walls", "2", "--inner-width", "450", "--infill", "100");
  check(r.code === 0 && got, r.err);
  for (const g of got) check(Math.abs(g.plastic / (20 * 20 * 0.2) - 1) < 0.02, g.plastic);
});

test("solid bottom and top", () => {
  let [, got] = run(stl(box(0, 0, 0, 20, 20, 4)), "--walls", "2", "--infill", "15", "--top", "4", "--bottom", "3");
  check(got);
  const [solid, sparse] = [["Internal solid infill"], ["Sparse infill"]];
  check(same(got.map(features), [["Bottom surface"], ...Array(2).fill(solid), ...Array(13).fill(sparse), ...Array(3).fill(solid), ["Top surface"]]));
  // Three layers of 20 need as much plastic as the density says.
  const inside = 20 - 2 * (0.42 + 0.42 + 0.0);
  const want = (0.15 * inside ** 2) / (0.42 - 0.2 * (1 - Math.PI / 4));
  // The way along the wall from one line to the next comes on top of that.
  const across = (g: Layer) =>
    sum(g.lines["Sparse infill"]!.flatMap(p => pairs(p).filter(([a, b]) => Math.min(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) > 0.01).map(([a, b]) => dist(a, b))));
  check(got.slice(3, 16).every(g => Math.abs(across(g) / want - 1) < 0.05));
  // Nothing without --infill, and only the skin with --infill 0.
  check(!run(stl(box(0, 0, 0, 20, 20, 4)))[1]!.some(g => Object.keys(g.lines).length > 0));
  [, got] = run(stl(box(0, 0, 0, 20, 20, 4)), "--infill", "0");
  check(got && same(features(got[0]!), ["Bottom surface"]) && same(features(got[10]!), []));
});

test("solid only where nothing covers", () => {
  // A tower 10 wide on a plate 30 wide: the plate is solid round the tower, sparse under it.
  let [, got] = run(stl([...box(0, 0, 0, 30, 30, 4), ...box(10, 10, 3.9, 20, 20, 8)]), "--walls", "2", "--infill", "15");
  check(got);
  const last = got[19]!;
  check(features(last).includes("Top surface") && features(last).includes("Sparse infill"));
  check(last.lines["Sparse infill"]!.every(p => p.every(([x, y]) => 9 < x && x < 21 && 9 < y && y < 21)));
  check(!last.lines["Top surface"]!.some(p => p.some(([x, y]) => 10.5 < x && x < 19.5 && 10.5 < y && y < 19.5)));
  // A roof wider than its stem: a bridge round the stem.
  [, got] = run(stl([...box(10, 10, 0, 20, 20, 4), ...box(0, 0, 4, 30, 30, 8)]), "--walls", "2", "--infill", "15");
  check(got && features(got[20]!).includes("Bridge") && !features(got[21]!).includes("Bridge"));
});

test("fine circle stays round", () => {
  // However many sides it has, no point of the wall is over 0.01 mm off, corners and middles alike.
  for (const sides of [200, 1000, 5000]) {
    const ring = range(sides).map((i): Point => [19 * Math.cos((2 * Math.PI * i) / sides), 19 * Math.sin((2 * Math.PI * i) / sides)]);
    const [, got] = run(stl(prism(ring)));
    check(got);
    for (const g of got) {
      const walls = g.walls["Outer wall"]!;
      check(walls.length === 1);
      const wall = walls[0]!;
      const points = [...wall, ...pairs(wall).map(([a, b]): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])];
      check(max(points.map(p => Math.abs(Math.hypot(p[0], p[1]) - 18.79))) < 0.01, sides);
    }
  }
});

const at = (tris: readonly Triangle[], z: number): Triangle[] => tris.map(t => t.map(([x, y, h]): Corner => [x, y, h + z]) as Triangle);

test("shapes that share their corners are not alike", () => {
  // Every corner of the second one is next to an edge of the square, but half of the square is missing.
  const square: Point[] = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const half: Point[] = [[0, 0], [20, 0], [20, 20], [19, 20], [0.01, 0.5], [0, 20]];
  for (const [low, high] of [[square, half], [half, square]] as const) {
    const [r, got] = run(stl([...prism(low, 2.0), ...at(prism(high, 2.0), 2)]), "--walls", "2", "--infill", "15");
    check(r.code === 0 && got, r.err);
    check(features(got[10]!).includes("Bridge") === (high === square));
  }
});

test("hollow when asked", () => {
  for (const size of [4, 20]) {
    const [, got] = run(stl(box(0, 0, 0, size, size, 2)), "--walls", "2", "--infill", "0", "--top", "0", "--bottom", "0");
    check(got && !got.some(g => Object.keys(g.lines).length > 0));
  }
  // One wall much thinner than the infill: the infill stays inside.
  const [r, got] = run(stl(box(0, 0, 0, 20, 20, 1)), "--width", "100", "--inner-width", "800", "--infill", "15");
  check(r.code === 0 && got && got.every(g => Object.values(g.lines).every(ps => ps.every(p => p.every(q => q.every(c => 0.1 < c && c < 19.9))))), r.err);
});

test("corner next to the first point", () => {
  // The contour ends 0.02 mm from where it began.
  const [, got] = run(stl(prism([[0, 0], [10, 0], [10, 10], [0.019, 10], [0.019, 0.05], [0.019, 0.001]])), "--width", "200");
  // The wall is 0.1 mm inside the side that is at 0.019.
  check(got && got.every(g => Math.abs(min(g.walls["Outer wall"]![0]!.filter(([, y]) => y > 5).map(([x]) => x)) - 0.119) < 0.007));
});

test("gaps are filled", () => {
  // Between the two sides of a wall 1.1 mm thick there are 0.3 mm.
  const fill = (data: Uint8Array, ...options: string[]) => {
    const [r, got] = run(data, "--walls", "2", "--infill", "15", ...options);
    check(r.code === 0 && got, r.err);
    return got;
  };
  for (const thick of [1.0, 1.1, 1.2]) {
    for (const g of fill(stl(box(0, 0, 0, 30, thick, 1)))) {
      const lines = g.lines["Gap infill"]!;
      check(lines.every(p => p.slice(1, -1).every(([, y]) => Math.abs(y - thick / 2) < 0.002)) && length(g, "Gap infill") > 28.5);
      check(Math.abs(g.plastic / (30 * thick * 0.2) - 1) < 0.05, [thick, g.plastic]);
    }
  }
  // Round a tube it is one line, as long as the middle of its side.
  const ring = (r: number, way: number) =>
    range(180).map((i): Point => [20 + r * Math.cos((way * i * Math.PI) / 90), 20 + r * Math.sin((way * i * Math.PI) / 90)]);
  let got = fill(stl([...prism(ring(10, 1)), ...prism(ring(8.9, -1))]));
  check(got.every(g => {
    const ls = g.lines["Gap infill"]!;
    return ls.length !== 1 || same(ls[0]![0], ls[0]![ls[0]!.length - 1]);
  }));
  check(got.every(g => Math.abs(length(g, "Gap infill") - 2 * Math.PI * 9.45) < 0.6));
  // It gets narrower with the wall, and ends where it is too narrow.
  [, got] = run(stl(prism([[0, 0], [30, 0], [30, 0.8], [0, 1.3]])), "--walls", "2", "--infill", "15") as [unknown, Layer[]];
  check(max(got[1]!.lines["Gap infill"]!.flatMap(p => p.map(([x]) => x))) < 27.5);
  // No gaps, no lines. Nor without infill, where only walls were asked for.
  check(![...fill(stl(box(0, 0, 0, 20, 20, 1))), ...run(stl(box(0, 0, 0, 30, 1.1, 1)), "--walls", "2")[1]!].some(g => "Gap infill" in g.lines));
});

test("slice wide gaps get two lines", () => {
  const round = (r: number, way: number) => range(90).map((i): Point => [128 + r * Math.cos((way * i * Math.PI) / 45), 128 + r * Math.sin((way * i * Math.PI) / 45)]);
  for (const [wide, count] of [[2.2, 1], [2.3, 1], [2.4, 2], [2.5, 2]] as Point[]) {
    // A straight wall, and a round one.
    for (const [data, long] of [[box(100, 100, 0, 130, 100 + wide, 2), 30], [[...prism(round(12, 1), 2), ...prism(round(12 - wide, -1), 2)], 2 * Math.PI * (12 - wide / 2)]] as const) {
      const text = gcode(stl(data), { enable_arc_fitting: "0" });
      const layer = new Print(text).lines.filter(l => l.layer === 5);
      const gap = sum(layer.filter(l => l.feature === "Gap infill").map(l => dist(l.a, l.b)));
      check(Math.abs(gap / long / count - 1) < 0.12, [wide, long, gap]);
      // No line is wider than the tip of the nozzle can press down, and the place is as full as before.
      const full = (sum(layer.map(l => l.feed)) * Math.PI * 0.875 ** 2) / (long * wide * 0.2);
      check(0.89 < full && full < 1.01, [wide, long, full]);
      const widths = text.split("; FEATURE: ").filter(t => t.startsWith("Gap infill")).flatMap(t => [...t.matchAll(/; LINE_WIDTH: (\S+)/g)].map(m => Number(m[1])));
      check(widths.length > 0 && max(widths) < 0.68, [wide, widths]);
    }
  }
});

test("slice does not part a line for a moment", () => {
  // Where the place is now and then just wide enough for two, it stays one line from end to end.
  const top = range(121).map((i): Point => [130 - i / 4, 102.31 + 0.07 * Math.cos((i / 20) * Math.PI)]);
  const waves = new Print(gcode(stl(prism([[100, 100], [130, 100], ...top], 2)), { enable_arc_fitting: "0" })).lines.filter(l => l.layer === 5 && l.feature === "Gap infill");
  check(waves.length > 0 && waves.slice(1).every((l, i) => dist(l.a, waves[i]!.b) < 0.01) && Math.abs(sum(waves.map(l => dist(l.a, l.b))) / 30 - 1) < 0.12, waves.length);
});

test("slice fills gaps", () => {
  const p = new Print(gcode(stl(box(100, 100, 0, 130, 101.1, 2)), { gap_infill_speed: "77", slow_down_for_layer_cooling: "0" }));
  const gap = p.lines.filter(l => l.feature === "Gap infill" && l.layer);
  check(gap.length > 0 && same(new Set(gap.map(l => round(l.speed))), new Set([77])));
  check(gcode(stl(box(100, 100, 0, 130, 101.1, 2)), { gap_infill_speed: "0.0" }));
  // A bar at 45 degrees where the infill only just fits, and does not on some layers: each has one or the other.
  const s = Math.sqrt(0.5);
  for (const thick of [1.9, 1.94, 1.96, 1.98, 2.0, 2.04]) {
    const bar: Point[] = [[0, 0], [60, 0], [60, thick], [0, thick]].map(([x, y]) => [100 + (x! - y!) * s, 100 + (x! + y!) * s]);
    const p2 = new Print(gcode(stl(prism(bar, 1.4)), { bottom_shell_layers: "7", elefant_foot_compensation: "0", initial_layer_line_width: "0.42" }));
    for (const k of range(1, 7)) {
      const used = (sum(p2.lines.filter(l => l.layer === k).map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.98;
      check(0.93 < used / (60 * thick * 0.2) && used / (60 * thick * 0.2) < 1.04, [thick, k, used / (60 * thick * 0.2)]);
    }
  }
  // 0.3 mm of plastic between the walls.
  check(gap.filter(l => dist(l.a, l.b) > 5).every(l => Math.abs((l.feed * Math.PI * 0.875 ** 2) / dist(l.a, l.b) - (1.1 - 0.84 + 0.2 * (1 - Math.PI / 4)) * 0.2 * 0.98) < 0.002));
});
