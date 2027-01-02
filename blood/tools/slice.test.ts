// SPDX-License-Identifier: AGPL-3.0-or-later
// What only the engine in Blood has to show. It also runs the tests of `slice` in tools/tests, except those in not-yet.ts:
// ENGINE=build/slicenv-engine-blood BLOOD=1 bun test ./tools/tests ./blood/tools/slice.test.ts
import { test } from "bun:test";
import { Print, check, dist, pairs, range, stl, sum, type Line, type Point, type Triangle } from "../../tools/gcode";
import { SUPPORT, box, gcode, prism, sliced, table, type Settings } from "../../tools/tests/scene";

const circle = (i: number, n: number, r: number): Point => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)];

function cone(n: number, r: number, h: number, [x, y]: Point = [120, 120]): Triangle[] {
  const ring = range(n).map(i => circle(i, n, r)).map(([a, b]): [number, number, number] => [x + a, y + b, 0]);
  return pairs(ring, true).flatMap(([a, b]): Triangle[] => [[[x, y, 0], b, a], [a, b, [x, y, h]]]);
}

const slab = stl([...box(120, 120, 0, 126, 126, 16), ...box(105, 105, 16, 140, 140, 18)]);

test("layers in blocks cool down", () => {
  const p = new Print(gcode(stl(box(100, 100, 0, 112, 112, 4))));
  check(p.times.slice(1, -1).every(t => t > 5.9) && p.fans.at(-2)![1] === 204 && p.fans.every(([k, f]) => k !== 0 || f === 0), p.times, p.fans);
});

test("does not depend on threads", () => {
  // The second case is a slab high on a post.
  const cones = stl([...cone(90, 20, 25), ...cone(5, 8, 12, [170, 120])]);
  const cases: [Uint8Array, Settings][] = [
    [cones, { seam_position: "aligned" }],
    [cones, { seam_position: "random" }],
    [slab, SUPPORT],
    [slab, { ...SUPPORT, support_type: "tree(auto)" }],
  ];
  for (const [data, c] of cases) {
    const [one, many] = ["1", "8"].map(n => {
      const [r, text] = sliced(data, c, { BLOOD_THREADS: n });
      check(r.code === 0 && text, r.err);
      return text;
    });
    check(one === many, c);
  }
});

/// How many lines of one layer cross, not counting ends that touch.
function crossings(lines: readonly Line[]): number {
  const side = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const all = lines
    .filter(({ a, b }) => a[0] !== b[0] || a[1] !== b[1])
    .map(({ a, b }) => ({ a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }))
    .sort((a, b) => a.x0 - b.x0);
  let out = 0;
  all.forEach((l, i) => {
    for (let k = i + 1; k < all.length && all[k]!.x0 <= l.x1; k++) {
      const o = all[k]!;
      if (o.y0 > l.y1 || o.y1 < l.y0) continue;
      const [m, n] = [dist(l.a, l.b), dist(o.a, o.b)];
      const [p, q, r, s] = [side(l.a, l.b, o.a) / m, side(l.a, l.b, o.b) / m, side(o.a, o.b, l.a) / n, side(o.a, o.b, l.b) / n];
      if (p * q < 0 && r * s < 0 && Math.min(...[p, q, r, s].map(Math.abs)) > 0.0011) out += 1;
    }
  });
  return out;
}

function checkCrossings(lines: readonly Line[], ...seen: unknown[]) {
  for (const [k, ls] of Map.groupBy(lines, l => l.layer)) {
    const n = crossings(ls);
    check(n === 0, ...seen, `${n} crossings on layer ${k}`);
  }
}

test("no lines cross", () => {
  const star = (n: number, r: number, s: number) => range(2 * n).map((i): Point => circle(i, 2 * n, i % 2 ? r : s)).map(([x, y]): Point => [120 + x, 120 + y]);
  const frame = [...box(100, 100, 0, 130, 130, 3), ...box(108, 108, 0, 122, 122, 3, true)];
  for (const data of [stl(cone(60, 15, 20)), table(), stl(prism(star(7, 15, 6), 3)), stl(prism(star(9, 12, 10), 3)), stl(frame)])
    checkCrossings(new Print(gcode(data)).lines);
});

/// Solid layers have the plastic that their area needs, away from the walls' own rounding.
test("filled places are full", () => {
  const p = new Print(gcode(stl(box(100, 100, 0, 140, 140, 3)), { sparse_infill_density: "100%", slow_down_for_layer_cooling: "0" }));
  for (const k of range(2, 14)) {
    const volume = (sum(p.lines.filter(l => l.layer === k).map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.98;
    check(Math.abs(volume / (40 * 40 * 0.2) - 1) < 0.015, k, volume);
  }
});

test("supports do not cross anything", () => {
  for (const support_type of ["normal(auto)", "tree(auto)"]) {
    const text = gcode(slab, { ...SUPPORT, support_type, brim_type: "auto_brim", skirt_loops: "1", skirt_distance: "2" });
    checkCrossings(new Print(text).lines, support_type);
  }
});

/// What is missing in the middle of the layers below and above is found, not only at their edges.
test("closes a cavity", () => {
  const hollow = stl([...box(100, 100, 0, 130, 130, 5), ...box(107, 107, 2, 123, 123, 3, true)]);
  const all = (16 * 16) / 0.5;
  for (const sparse_infill_pattern of ["grid", "line", "gyroid"]) {
    const { lines } = new Print(gcode(hollow, { sparse_infill_pattern }), { lazy: true });
    const long = (k: number, ...names: string[]) => sum(lines.filter(l => l.layer === k && names.includes(l.feature)).map(l => dist(l.a, l.b)));
    check(long(15, "Bridge") > all && long(9, "Top surface") > all, sparse_infill_pattern);
    check([5, 8, 12, 17].every(k => long(k, "Bridge", "Top surface") === 0), sparse_infill_pattern);
    check(long(16, "Internal solid infill") > all && long(8, "Internal solid infill") > all, sparse_infill_pattern);
  }
});
