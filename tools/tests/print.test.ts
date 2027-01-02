// SPDX-License-Identifier: AGPL-3.0-or-later
// Thin walls, infill, supports, nozzle offset, skipping objects, arcs, timelapse, and CLI errors.
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import {
  Print,
  check,
  dist,
  layers,
  max,
  min,
  mod,
  pairs,
  range,
  round,
  same,
  stl,
  sum,
  without,
  type Corner,
  type Line,
  type Point,
  type Triangle,
} from "../gcode";
import { PRINTER, SUPPORT, ask, block, box, gcode, inFolder, prism, report, run, settings, sliced, table, test, type Settings } from "./scene";

test("slice draws one wide line in a long thin wall without any setting", () => {
  const plain: Settings = { elefant_foot_compensation: "0", wall_loops: "2", brim_type: "no_brim", skirt_loops: "0" };
  for (const thick of [0.45, 0.55, 0.65]) {
    const text = gcode(stl(box(100, 100, 0, 140, 100 + thick, 1)), plain);
    const some = new Print(text).lines.filter(l => l.layer === 3);
    const plastic = (sum(some.map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.2;
    check(Math.abs(plastic / (40 * thick) - 1) < 0.13, thick, plastic / (40 * thick));
  }
  // A pin thinner than a line stays, whatever is printed beside it.
  const pin = box(100, 120, 0, 100.35, 120.35, 1);
  for (const wall of [0.6, 3]) {
    const text = gcode(stl([...box(100, 100, 0, 140, 100 + wall, 1), ...pin]), plain);
    check(new Print(text).lines.some(l => l.layer === 3 && l.a[1] > 119), wall);
  }
  // A ring ends a little before its start, and every wall goes the same way round.
  const ring = (r: number): Point[] => range(60).map(i => [120 + r * Math.cos((i * Math.PI) / 30), 120 + r * Math.sin((i * Math.PI) / 30)]);
  for (const wall_direction of ["ccw", "cw"]) {
    const tube = gcode(stl([...prism(ring(10)), ...prism(ring(9.4).toReversed())]), { ...plain, seam_gap: "0.5", wall_direction });
    const way = new Print(tube).lines.filter(l => l.layer === 3);
    const turn = Math.sign(sum(way.map(l => (l.a[0] - 120) * (l.b[1] - 120) - (l.a[1] - 120) * (l.b[0] - 120))));
    const gap = dist(way[0]!.a, way.at(-1)!.b);
    check(turn === (wall_direction === "cw" ? -1 : 1) && gap > 0.4 && gap < 0.6, wall_direction, turn, gap);
  }
  // Beside a notch the wall is thin only for 2 mm: it still goes round in one piece.
  const notched: Point[] = [[100, 100], [130, 100], [130, 110], [116, 110], [116, 100.6], [114, 100.6], [114, 110], [100, 110]];
  const text = gcode(stl(prism(notched, 1)), plain);
  const walls = new Print(text).lines.filter(l => l.layer === 3 && l.feature === "Outer wall");
  check(walls.length > 0 && walls.slice(1).every((l, i) => dist(walls[i]!.b, l.a) < 0.2), walls.length);
});

test("slice draws one line in thin places", () => {
  // A wall that gets from 0 to 4 mm thick: everywhere as much plastic as there is room, except where a line is too narrow.
  const data = stl(prism([[100, 100], [176, 98], [176, 102]], 1.4));
  const plain: Settings = { elefant_foot_compensation: "0", sparse_infill_density: "100%", wall_loops: "3", bottom_shell_layers: "7" };
  for (const [walls, least, near] of [
    [{ wall_generator: "arachne" }, 0.35, 0.11],
    [{ detect_thin_wall: "1" }, 0.35, 0.13],
    [{}, 0.9, 0.12],
  ] as [Settings, number, number][]) {
    const [r, text] = sliced(data, { ...plain, ...walls });
    check(same(JSON.parse(r.out).ignored, []), r.out);
    const used = new Map<number, number>();
    for (const { layer: k, a, b, feed: e } of new Print(text!).lines) {
      if (k === 3) {
        const n = Math.max(1, Math.ceil(dist(a, b) / 0.05));
        for (const i of range(n)) {
          const at = Math.floor((a[0] + ((b[0] - a[0]) * (i + 0.5)) / n - 100) / 4);
          used.set(at, (used.get(at) ?? 0) + ((e / n) * Math.PI * 0.875 ** 2) / 0.98 / 0.2);
        }
      }
    }
    for (const [at, plastic] of used) {
      const thick = ((at * 4 + 2) * 4) / 76;
      check(thick < least || Math.abs(plastic / (thick * 4) - 1) < near, walls, thick, plastic / (thick * 4));
    }
  }
  // The cross in a keycap: one line round it that is as wide as the wall, and starts in one place on all layers.
  const cross = (a: number, b: number): Point[] =>
    [[-a, -b], [-b, -b], [-b, -a], [b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b]].map(
      ([x, y]) => [120 + x!, 120 + y!],
    );
  const hollow = stl([...prism(cross(2.7, 1.3), 2), ...prism(cross(2.1, 0.7).toReversed(), 2)]);
  const p = new Print(gcode(hollow, { wall_generator: "arachne", ...plain }));
  for (const k of range(1, 10)) {
    const lines = p.lines.filter(l => l.layer === k);
    check(same(new Set(lines.map(l => l.feature)), new Set(["Outer wall"])) && pairs(lines).every(([a, b]) => same(a.b, b.a)), k);
    const total = sum(lines.map(l => dist(l.a, l.b)));
    check(total > 17 && total < 20 && dist(lines[0]!.a, lines[lines.length - 1]!.b) < 0.2);
    // The sides of the line are round, and it cuts the corners a little.
    const ratio = (sum(lines.map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.98 / 0.2 / 11.52;
    check(ratio > 0.84 && ratio < 1.01);
  }
  // What is thinner than the least detail stays empty, and what has no effect is told.
  const sheet = stl([...box(100, 100, 0, 130, 100.25, 2), ...box(100, 110, 0, 130, 113, 2)]);
  const lines = (c: Settings = {}) =>
    new Print(gcode(sheet, { wall_generator: "arachne", ...c })).lines.filter(l => l.feature === "Outer wall" && l.a[1] < 105 && l.layer === 3).length;
  check(lines() > 0 && lines({ min_feature_size: "75%" }) === 0);
  check(same(report(sheet, { wall_generator: "arachne", wall_distribution_count: "2" }).ignored, ["wall_distribution_count"]));
});

test("slice widens the inner walls instead of a thin line", () => {
  // Walls 1.6 to 2 mm thick have room for two lines on both sides and a little more.
  for (const [thick, solid] of [[1.75, false], [1.85, false], [1.95, false], [1.85, true]] as [number, boolean][]) {
    const outline: Point[] = [[100, 100], [130, 100], [130, 130], [100, 130]];
    const t = thick;
    const hole: Point[] = [[100 + t, 100 + t], [130 - t, 100 + t], [130 - t, 130 - t], [100 + t, 130 - t]];
    const data = stl(solid ? prism([[100, 100], [130, 100], [130, 100 + t], [100, 100 + t]], 1) : [...prism(outline, 1), ...prism(hole.toReversed(), 1)]);
    const plain: Settings = { elefant_foot_compensation: "0", wall_loops: "2" };
    const used = (text: string) => sum(new Print(text).lines.filter(l => l.layer === 2).map(l => l.feed));
    const wide = gcode(data, { ...plain, wall_generator: "arachne" });
    const usual = gcode(data, plain);
    check(usual.includes("; FEATURE: Gap infill") && !wide.includes("; FEATURE: Gap infill"), thick);
    // The plastic is the same, the visible walls stay, and no line gets much wider than the nozzle can press.
    check(Math.abs(used(wide) / used(usual) - 1) < 0.01, thick, used(wide), used(usual));
    const outer = (text: string) => new Print(text).lines.filter(l => l.layer === 2 && l.feature === "Outer wall").map(l => [...l.a, ...l.b].join()).sort();
    check(same(outer(wide), outer(usual)));
    const widths = [...wide.matchAll(/; LINE_WIDTH: ([\d.]+)/g)].map(m => +m[1]!);
    check(max(widths) > 0.47 && max(widths) < 0.65, thick, max(widths));
  }
});

test("slice draws a shelf in the air with arcs", () => {
  const lift = (tris: Triangle[], z: number) => tris.map(t => t.map(c => [c[0], c[1], c[2] + z]) as Triangle);
  const post = (wide = 20): Triangle[] => box(100, 100, 0, 110, 100 + wide, 6);
  const round: Point[] = [[100, 100], [110, 100], ...range(1, 24).map(i => [110 + 8 * Math.sin((Math.PI * i) / 24), 110 - 10 * Math.cos((Math.PI * i) / 24)] as Point), [110, 120], [100, 120]];
  const on: Settings = { ...SUPPORT, support_type: "tree(auto)", arc_overhangs: "1" };
  // The layer over the post.
  const at = 30;
  for (const [name, tris] of [
    ["square", [...post(), ...box(100, 100, 6, 118, 120, 8)]],
    ["wide", [...post(30), ...box(100, 100, 6, 119, 130, 8)]],
    ["round", [...post(), ...lift(prism(round, 2), 6)]],
    ["turned", [...post(), ...lift(prism([[100, 100], [110, 100], [119, 116], [112, 120], [100, 120]], 2), 6)]],
  ] as [string, Triangle[]][]) {
    for (const arcs of ["0", "1"]) {
      const [r, text] = sliced(stl(tris), { ...on, enable_arc_fitting: arcs });
      check(r.code === 0 && same(JSON.parse(r.out).ignored, []) && JSON.parse(r.out).arcs === 1 && !text!.includes("; FEATURE: Support"), name, r.out, r.err);
      const p = new Print(text!);
      const all = p.lines.filter(l => l.layer === at);
      const first = all.findIndex(l => l.feature === "Bridge");
      const [firm, waves] = [all.slice(0, first), all.slice(first)];
      check(firm.length > 0 && waves.length > 50 && waves.every(l => l.feature === "Bridge" && l.speed === 2), name, waves.length);
      // What is in the air comes last, and every place of it is beside what was there before.
      check(firm.every(l => l.a[0] < 110.3 && l.b[0] < 110.3), name);
      const there = firm.slice();
      const near = (q: Point, l: Line) => {
        const [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
        const t = Math.min(1, Math.max(0, ((q[0] - l.a[0]) * x + (q[1] - l.a[1]) * y) / (x * x + y * y || 1)));
        return Math.hypot(q[0] - l.a[0] - x * t, q[1] - l.a[1] - y * t);
      };
      let path: Line[] = [];
      for (const [i, l] of waves.entries()) {
        if (path.length > 0 && !same(path[path.length - 1]!.b, l.a)) {
          there.push(...path);
          path = [];
        }
        // The last lines go round the edge, past the ends of the arcs.
        const most = i > waves.length - 60 && l.a[0] > 110 ? 0.72 : 0.41;
        for (const t of [0, 0.5, 1]) {
          const q: Point = [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t];
          check(min(there.map(o => near(q, o))) < most, name, i, waves.length, q, min(there.map(o => near(q, o))));
        }
        path.push(l);
      }
      // As much plastic as the shelf has room for, but for small gaps at the edge.
      const room = { square: 160, wide: 270, round: (Math.PI * 80) / 2, turned: 94 }[name]!;
      const used = (sum(waves.map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.98 / 0.2;
      check(used / room > 0.9 && used / room < 1.06, name, used / room);
      // The next layers are slow over the shelf, and then it goes on as ever. Blood slows down nothing else of them.
      const fast = (k: number) => max(p.lines.filter(l => l.layer === k && l.a[0] + l.b[0] > 220).map(l => l.speed));
      check(fast(at + 1) <= 40 && fast(at + 3) <= 40 && fast(at + 4) > 40, name, fast(at + 1), fast(at + 4));
    }
  }
  // What reaches too far, or has a hole, or lies on two sides is printed as ever.
  const as = (tris: Triangle[], c: Settings = {}) => {
    const [a, b] = ["0", "1"].map(v => gcode(stl(tris), { ...on, arc_overhangs: v, ...c }));
    return a === b;
  };
  check(as([...post(), ...box(100, 100, 6, 123, 120, 8)]) && !as([...post(), ...box(100, 100, 6, 123, 120, 8)], { arc_overhang_reach: "14" }));
  check(as([...post(), ...box(100, 100, 6, 118, 120, 8), ...box(112, 108, 6, 115, 112, 8, true)]));
  check(as([...post(), ...box(118, 100, 0, 128, 120, 6), ...box(100, 100, 6, 128, 120, 8)]));
  // The line round a corner this sharp would hang in the air. A wide nozzle has arcs, too.
  check(as([...post(), ...lift(prism([[100, 100], [110, 100], [119, 100.5], [110, 104], [110, 120], [100, 120]], 2), 6)]));
  check(!as([...post(), ...box(100, 100, 6, 118, 120, 8)], { nozzle_diameter: "0.8", layer_height: "0.3" }));
});

test("slice lays both ends of internal bridges on something", () => {
  // The floor of a hollow in the middle of the infill.
  const tris = [...box(100, 100, 0, 140, 140, 14), ...box(113, 116, 7, 121, 123, 10, true)];
  const near = (q: Point, l: Line) => {
    const [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
    const t = Math.min(1, Math.max(0, ((q[0] - l.a[0]) * x + (q[1] - l.a[1]) * y) / (x * x + y * y || 1)));
    return Math.hypot(q[0] - l.a[0] - x * t, q[1] - l.a[1] - y * t);
  };
  for (const sparse_infill_pattern of ["grid", "gyroid", "triangles", "cubic", "crosshatch", "honeycomb", "line"]) {
    for (const enable_arc_fitting of ["0", "1"]) {
      const p = new Print(gcode(stl(tris), { sparse_infill_pattern, sparse_infill_density: "15%", enable_arc_fitting }));
      const by = Map.groupBy(p.lines, l => l.layer);
      const long = p.lines.filter(l => l.layer > 20 && l.layer < 40 && l.feature === "Internal Bridge" && dist(l.a, l.b) > 1.5);
      const loose = long.filter(l => [l.a, l.b].some(q => !by.get(l.layer - 1)!.some(o => near(q, o) < 0.55)));
      check(long.length > 10 && loose.length <= long.length * 0.1, sparse_infill_pattern, long.length, loose.length);
    }
  }
});

test("slice slows down lines inside that go over nothing", () => {
  // The rim round the upper box gets a narrow solid place above the grid.
  const tris = [...box(100, 100, 0, 140, 140, 5), ...box(103, 103, 5, 137, 137, 8)];
  const c = { sparse_infill_density: "10%", sparse_infill_pattern: "grid", internal_solid_infill_speed: "200", gap_infill_speed: "200", internal_bridge_speed: "60", slow_down_for_layer_cooling: "0", filament_max_volumetric_speed: "30" };
  const p = new Print(gcode(stl(tris), c));
  const by = Map.groupBy(p.lines, l => l.layer);
  const near = (q: Point, l: Line) => {
    const [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
    const t = Math.min(1, Math.max(0, ((q[0] - l.a[0]) * x + (q[1] - l.a[1]) * y) / (x * x + y * y || 1)));
    return Math.hypot(q[0] - l.a[0] - x * t, q[1] - l.a[1] - y * t);
  };
  let [slow, fast] = [0, 0];
  for (const k of range(20, 30)) {
    for (const l of by.get(k)!.filter(l => l.feature === "Internal solid infill" || l.feature === "Gap infill")) {
      const long = dist(l.a, l.b);
      const n = Math.ceil(long / 0.25);
      let [run, longest] = [0, 0];
      for (const i of range(n + 1)) {
        const q: Point = [l.a[0] + ((l.b[0] - l.a[0]) * i) / n, l.a[1] + ((l.b[1] - l.a[1]) * i) / n];
        run = by.get(k - 1)!.some(o => near(q, o) < 0.45) ? 0 : run + long / n;
        longest = Math.max(longest, run);
      }
      if (longest > 2.5) check(l.speed === 60, k, l, longest);
      if (longest > 2.5) slow += long;
      // What lies on something all the way is as fast as ever.
      if (l.speed === 200) fast += long;
      check(l.speed === 60 || l.speed === 200, l);
    }
  }
  check(slow > 20 && fast > 500, slow, fast);
});

test("slice holds the ceiling over the head of a screw", () => {
  const round = (r: number, z0: number, z1: number, x = 110, y = 110): Triangle[] => {
    const at = (i: number, z: number): Corner => [x + r * Math.cos((Math.PI * i) / 32), y + r * Math.sin((Math.PI * i) / 32), z];
    return range(64).flatMap(i => [[at(i + 1, z0), at(i, z0), at(i, z1)], [at(i + 1, z0), at(i, z1), at(i + 1, z1)], [[x, y, z0], at(i, z0), at(i + 1, z0)], [[x, y, z1], at(i + 1, z1), at(i, z1)]] as Triangle[]);
  };
  // A wide hole from below up to 4 mm, and a narrow one from there on.
  const deep = [...box(100, 100, 0, 120, 120, 8), ...round(5.5, 0, 4), ...round(2.2, 4, 8)];
  const c = { ...SUPPORT, support_type: "tree(auto)", sparse_infill_density: "20%" };
  const near = (q: Point, l: Line) => {
    const [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
    const t = Math.min(1, Math.max(0, ((q[0] - l.a[0]) * x + (q[1] - l.a[1]) * y) / (x * x + y * y || 1)));
    return Math.hypot(q[0] - l.a[0] - x * t, q[1] - l.a[1] - y * t);
  };
  // How many millimetres of visible walls and bridges longer than 1 mm have an end over nothing.
  const loose = (p: Print, k: number) => {
    const under = p.lines.filter(l => l.layer === k - 1);
    return sum(p.lines.filter(l => l.layer === k && /Bridge|Outer/.test(l.feature) && dist(l.a, l.b) > 1 && [l.a, l.b].some(q => !under.some(o => near(q, o) < 0.6))).map(l => dist(l.a, l.b)));
  };
  const at = 20;
  const print = (v: string, more: Settings = {}): [Print, string, number | undefined] => {
    const [r, text] = sliced(stl(deep), { ...c, counterbore_hole_bridging: v, ...more });
    check(r.code === 0, r.err);
    check(same(JSON.parse(r.out).ignored, []), r.out);
    return [new Print(text!), text!, JSON.parse(r.out).counterbores];
  };
  const [plain, , none] = print("none", { enable_support: "0" });
  check(loose(plain, at) > 30 && none === undefined, loose(plain, at), none);
  for (const enable_support of ["0", "1"]) {
    const [p, text, count] = print("partiallybridge", { enable_support });
    check(count === 1 && !text.includes("; FEATURE: Support"), count);
    check(loose(p, at) === 0 && loose(p, at + 1) === 0, loose(p, at), loose(p, at + 1));
    // First a slot from one side to the other, then a square, then the hole. Nothing is in the hole.
const gap = (k: number, way: 0 | 1) => {
      // Where the visible walls cross the axis through the middle.
      const on = p.lines.filter(l => l.layer === k && l.feature === "Outer wall" && (l.a[1 - way]! - 110) * (l.b[1 - way]! - 110) <= 0).map(l => Math.abs((l.a[way]! + l.b[way]!) / 2 - 110));
      return 2 * min(on);
    };
    check([gap(at, 1), gap(at + 1, 0), gap(at + 1, 1)].every(g => g > 4.3 && g < 4.9), gap(at, 1), gap(at + 1, 0), gap(at + 1, 1));
    check(gap(at, 0) > 10, gap(at, 0));
    check(p.lines.filter(l => l.layer >= at).every(l => near([110, 110], l) > 2.2));
    // From the third layer on the hole is round.
    const ring = (q: Print) => q.lines.filter(l => l.layer === at + 2 && l.feature === "Outer wall" && near([110, 110], l) < 4).map(l => dist(l.a, l.b));
    check(Math.abs(sum(ring(p)) - sum(ring(plain))) < 0.1 && ring(p).length > 20, ring(p).length);
  }
  // The other way closes the hole with one layer.
  const [film, text, count] = print("sacrificiallayer");
  const over = (k: number) => film.lines.some(l => l.layer === k && near([110, 110], l) < 0.3);
  check(count === 1 && over(at) && !over(at + 1) && !text.includes("; FEATURE: Support") && loose(film, at) === 0, count, loose(film, at));
  // A ring that hangs on nothing outside, and a ceiling that is too thin, stay as they are.
  const as = (tris: Triangle[]) => gcode(stl(tris), { ...c, counterbore_hole_bridging: "partiallybridge" }) === gcode(stl(tris), c);
  check(as([...box(108, 108, 0, 112, 112, 4), ...box(100, 100, 4, 120, 120, 8), ...box(114, 114, 4, 117, 117, 8, true)]));
  check(as([...box(100, 100, 0, 120, 120, 4.4), ...round(5.5, 0, 4), ...round(2.2, 4, 4.4)]));
  // So do a wide lid with a window, a hole that gets narrower, and two holes that do not fit into one slot.
  check(as([...box(100, 100, 0, 130, 130, 8), ...box(102, 102, 0, 128, 128, 4, true), ...box(110, 110, 4, 120, 120, 8, true)]));
  check(as([...box(100, 100, 0, 120, 120, 8), ...round(5.5, 0, 4), ...round(3, 4, 4.2), ...round(2.6, 4.2, 8)]));
  const long = (y: number) => [...box(100, 100, 0, 120, 120, 8), ...box(104, 102, 0, 116, 118, 4, true), ...round(2, 4, 8, 107.5, 107), ...round(2, 4, 8, 112.5, y)];
  check(as(long(108.5)) && !as(long(107)) && !as(long(113.5)));
  // Two that begin one layer after the other do not mind each other.
  const two = [...box(100, 100, 0, 120, 120, 8), ...round(4, 0, 4, 105, 110), ...round(1.7, 4, 8, 105, 110), ...round(4, 0, 4.2, 115, 110), ...round(1.7, 4.2, 8, 115, 110)];
  check(JSON.parse(sliced(stl(two), { ...c, counterbore_hole_bridging: "partiallybridge" })[0].out).counterbores === 2);
  // The lines of the second layer could not go across.
  check(same(JSON.parse(sliced(stl(deep), { ...c, counterbore_hole_bridging: "partiallybridge", bridge_angle: "45" })[0].out).ignored, ["counterbore_hole_bridging"]));
});

test("slice goes up where the last layer ended", () => {
  // A line there and one back over it: no way between them, but the nozzle has to go up. `Print` finds it if not.
  for (const walls of [1, 2]) {
    const steps = range(walls).flatMap(i =>
      range(6).flatMap(k => box(100 + i, 100 + 2 * i, k * 0.2, 112 + i + (Math.floor(k / 2) % 2) * 0.3, 100.4 + 2 * i, (k + 1) * 0.2)),
    );
    const text = gcode(stl(steps), { retract_when_changing_layer: "0", retraction_minimum_travel: "3" });
    check(same(new Set(new Print(text, { lazy: true, least: 3 }).lines.map(l => l.layer)), new Set(range(6))), walls);
  }
});

test("slice keeps details inside", () => {
  // Ribs between engraved lines, thinner than a line: one line in each, no wider than it has to be, and none outside.
  const ribs = range(5).flatMap(i => box(105 + 2 * i, 108, 1, 105.3 + 2 * i, 112, 2));
  const p = new Print(gcode(stl([...box(100, 100, 0, 120, 120, 1), ...ribs])));
  const lines = p.lines.filter(l => l.layer === 7);
  check(
    lines.length >= 5 &&
      lines.every(l => l.feature === "Outer wall" && Math.abs(mod(l.a[0] - 105.15 + 1, 2) - 1) < 0.01 && l.a[1] > 107.99 && l.a[1] < 112.01),
    lines,
  );
  // A tip at a wall does not get a line round it.
  const spike: Point[] = [[100, 100], [120, 100], [120, 110], [110.15, 110], [110.15, 110.3], [109.85, 110.3], [109.85, 110], [100, 110]];
  check(max(new Print(gcode(stl(prism(spike, 2)))).lines.filter(l => l.layer > 1).map(l => Math.max(l.a[1], l.b[1]))) < 110.05);
});

test("slice fills narrow places", () => {
  // A frame with room for one line and a half between its walls: one line all along, and no crumbs of infill.
  const ring = (a: number, way: number): Point[] => {
    const pts: Point[] = [[-a, -a], [a, -a], [a, a], [-a, a]].map(([x, y]) => [120 + x!, 120 + y!]);
    return way < 0 ? pts.toReversed() : pts;
  };
  const thick = 0.84 + 0.81 + 0.6;
  const p = new Print(gcode(stl([...prism(ring(12, 1), 4), ...prism(ring(12 - thick, -1), 4)]), { elefant_foot_compensation: "0" }));
  for (const k of range(6, 14)) {
    const lines = p.lines.filter(l => l.layer === k);
    check(same(new Set(lines.map(l => l.feature)), new Set(["Outer wall", "Inner wall", "Gap infill"])), k);
    const used = (sum(lines.map(l => l.feed)) * Math.PI * 0.875 ** 2) / 0.98 / 0.2;
    const ratio = used / (24 ** 2 - (24 - 2 * thick) ** 2);
    check(ratio > 0.93 && ratio < 1.03, k, used);
  }
});

test("slice is solid behind slopes", () => {
  // A pyramid without its top: behind its walls it is solid where the wall of a layer nearby is.
  const [low, high] = ([
    [15, 0],
    [9, 6],
  ] as [number, number][]).map(([a, z]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Corner => [120 + x! * a, 120 + y! * a, z]));
  const shape = stl(block([...low!, ...high!]));
  const solid = (c: Settings = {}) =>
    sum(new Print(gcode(shape, c)).lines.filter(l => l.layer === 12 && (l.feature === "Gap infill" || l.feature === "Internal solid infill")).map(l => l.feed));
  const [a, b] = [solid(), solid({ ensure_vertical_shell_thickness: "none" })];
  check(a > 3 && b < a / 2, a, b);
});

test("slice leaves out crumbs behind slopes", () => {
  // A star whose tips move in: what is behind their walls is too small to be solid. Under its flat top it is.
  const n = 24;
  const ring = (tip: number, z: number): Corner[] =>
    range(n).map(i => {
      const r = i % 2 ? tip : 17;
      return [120 + r * Math.cos((2 * Math.PI * i) / n), 120 + r * Math.sin((2 * Math.PI * i) / n), z];
    });
  const [low, high] = [ring(20, 0), ring(15, 6)];
  const shape: Triangle[] = [];
  for (const i of range(n)) {
    const j = (i + 1) % n;
    shape.push([low[i]!, low[j]!, high[j]!], [low[i]!, high[j]!, high[i]!], [low[j]!, low[i]!, [120, 120, 0]], [high[i]!, high[j]!, [120, 120, 6]]);
  }
  const lines = new Print(gcode(stl(shape))).lines;
  const solid = (k: number) =>
    sum(lines.filter(l => l.layer === k && ["Gap infill", "Internal solid infill", "Top surface"].includes(l.feature)).map(l => l.feed));
  check(solid(15) === 0 && solid(29) > 40, solid(15), solid(29));
});

test("slice top goes on under letters", () => {
  // Nine small posts on a plate: the top under them is in one piece. Under a long wall there are lines along it.
  const under = (posts: [number, number, number, number][], wide = 30) => {
    const shape = [...box(100, 100, 0, 100 + wide, 130, 2), ...posts.flatMap(p => box(p[0], p[1], 2, p[2], p[3], 4))];
    return Object.fromEntries(
      new Print(gcode(stl(shape))).lines
        .toReversed()
        .filter(l => l.layer === 9 && !l.feature.includes("wall"))
        .map(l => [l.feature, l.feed]),
    );
  };
  const small = under(range(3).flatMap(i => range(3).map((j): [number, number, number, number] => [105 + 8 * i, 105 + 8 * j, 107 + 8 * i, 107 + 8 * j])));
  check(same(new Set(Object.keys(small)), new Set(["Top surface"])), small);
  const long = under([[101, 110, 229, 112.4]], 130);
  check(Object.keys(long).length === 2, long);
});

test("slice goes through the inside once", () => {
  // Wide places with sparse infill and narrow ones with one line, by turns: all that is inside is printed on one way along them.
  const upper: Point[] = range(5).flatMap(i => [
    [60 + 24 * i, 128],
    [72 + 24 * i, 128],
    [72 + 24 * i, 121.1],
    [84 + 24 * i, 121.1],
  ]);
  const bar: Point[] = [[60, 119], [upper[upper.length - 1]![0], 119], ...upper.toReversed()];
  const lines = new Print(gcode(stl(prism(bar, 6)))).lines.filter(l => l.layer === 15 && !l.feature.includes("wall"));
  const kinds = lines.filter((a, i) => i === lines.length - 1 || a.feature !== lines[i + 1]!.feature).map(a => a.feature);
  check(same(new Set(kinds), new Set(["Sparse infill", "Gap infill"])) && kinds.length >= 8, kinds);
});

test("slice takes a short way between supports", () => {
  // Going to the nearest one each time leaves some for the end, and the way back to them makes 760 mm.
  const places: Point[] = [
    [64, 175], [46, 95], [60, 156], [145, 150], [196, 127], [83, 54], [154, 37],
    [185, 30], [208, 144], [98, 214], [88, 181], [37, 35], [36, 196], [127, 205],
  ];
  const tris = [...places.flatMap(([x, y]) => box(x, y, 4, x + 8, y + 8, 5)), ...box(5, 5, 0, 10, 10, 5)];
  const lines = new Print(gcode(stl(tris), SUPPORT), { lazy: true }).lines.filter(l => l.layer === 10 && l.feature === "Support");
  const way = sum(pairs(lines).map(([a, b]) => dist(a.b, b.a)));
  check(way < 600, way);
});

test("slice branches in a row meet", () => {
  // Under a ledge the branches stand in a row along the wall, all as far from the next. If each one went to the nearest,
  // all would go the same way and none would meet another for long.
  const tris = [...box(60, 120, 0, 180, 123, 14), ...box(60, 117.5, 10, 180, 120, 14)];
  const lines = new Print(gcode(stl(tris), { ...SUPPORT, support_type: "tree(auto)" }), { lazy: true }).lines.filter(l => l.feature === "Support");
  const count = (k: number) => {
    let [many, end] = [0, -1];
    const spans = lines
      .filter(l => l.layer === k)
      .map((l): Point => [Math.min(l.a[0], l.b[0]), Math.max(l.a[0], l.b[0])])
      .sort((u, v) => u[0] - v[0] || u[1] - v[1]);
    for (const [a, b] of spans) {
      many += a > end + 0.5 ? 1 : 0;
      end = Math.max(end, b);
    }
    return many;
  };
  check(count(45) > 40 && count(35) > 0 && count(35) < 0.6 * count(45), range(10).map(i => count(i * 5)));
});

test("slice goes round inside the part", () => {
  // A comb: from one tooth to the next the straight way is through the air, but there is one inside the back.
  const teeth: Point[] = range(12).flatMap(i => [
    [60 + 5 * i, 126],
    [60 + 5 * i, 120],
    [61.1 + 5 * i, 120],
    [61.1 + 5 * i, 126],
  ]);
  const comb = prism([...teeth, [teeth[teeth.length - 1]![0], 129], [60, 129]], 4);
  const pulls: Record<string, number> = {};
  let bent = 0;
  for (const lazy of ["0", "1"]) {
    const text = gcode(stl(comb), { reduce_infill_retraction: lazy });
    // No way without pulling back crosses a visible wall: Print looks at each.
    const ways = new Print(text, { lazy: true }).low;
    pulls[lazy] = text.split("; WIPE_START").length - 1;
    bent = pairs(ways).filter(([a, b]) => same(a.b, b.a)).length;
  }
  check(pulls["1"]! < 0.5 * pulls["0"]! && bent > 50, pulls, bent);
});

test("slice warns about what hangs in the air", () => {
  const [leg, part] = [box(100, 100, 0, 110, 110, 10), box(120, 100, 4, 126, 105, 10)];
  const r = report(stl([...leg, ...part]));
  const at = r.floating_at[0];
  check(r.floating === r.floating_at.length && r.floating === 1 && Math.abs(at.z - 4) < 0.21 && Math.abs(at.mm2 - 30) < 0.5, r);
  check(at.x > 119.9 && at.x < 126.1 && at.y > 99.9 && at.y < 105.1, r);
  // A support holds it, and so does a bridge or a wall that leans out.
  for (const kind of ["normal(auto)", "tree(auto)"])
    check(!("floating" in report(stl([...leg, ...part]), { ...SUPPORT, support_type: kind })), kind);
  check(!("floating" in report(table())));
  // A point that stands on the plate gives no line there, and all the rest would be in the air.
  const tip: Corner[] = [[120, 120, 0], [110, 110, 10], [130, 110, 10], [130, 130, 10], [110, 130, 10]];
  const cone: Triangle[] = [
    ...([[1, 2], [2, 3], [3, 4], [4, 1]] as [number, number][]).map(([a, b]): Triangle => [tip[0]!, tip[b]!, tip[a]!]),
    [tip[1]!, tip[2]!, tip[3]!],
    [tip[1]!, tip[3]!, tip[4]!],
  ];
  for (const skirt of ["0", "2"]) {
    const [res, text] = sliced(stl(cone), { skirt_loops: skirt });
    check(res.code === 1 && res.err.includes("first layer is empty") && text === undefined, skirt, res);
  }
});

test("slice says more", () => {
  inFolder(d => {
    const [model, out, conf] = [join(d, "m.stl"), join(d, "o.gcode"), join(d, "s.txt")];
    writeFileSync(model, stl(box(100, 100, -1.5, 120, 120, 10)));
    const code: Settings = { machine_start_gcode: "G28\\n; bed {print_bed_max[0]} {print_bed_max[1]} {max_print_height} {first_layer_height}" };
    writeFileSync(conf, settings(code), "utf8");
    const r = ask(["slice", model, out, "--settings", conf, "--progress"]);
    const steps = r.err.replace(/\n$/, "").split("\n").filter(Boolean).map(l => Number(l.split(/\s+/)[1]));
    check(r.code === 0 && same(steps, [...steps].sort((a, b) => a - b)) && steps[steps.length - 1] === 100 && steps.length > 3, r);
    check(JSON.parse(r.out).moved_z_mm === 1.5 && !sliced(stl(box(100, 100, 0, 120, 120, 2)))[0].out.includes("moved_z_mm"));
    const body = readFileSync(out, "utf8");
    check(body.includes("; bed 256 256 "), [...body.matchAll(/; bed.*/g)].map(m => m[0]));
  });
  // The printer looks for spaghetti only while it prints.
  const text = gcode(stl(box(100, 100, 0, 120, 120, 2)), { printer_model: "Bambu Lab A1" });
  const [i1, i2, i3, i4] = [text.indexOf("M981 S1"), text.indexOf("CHANGE_LAYER"), text.lastIndexOf("; FEATURE: Internal"), text.indexOf("M981 S0")];
  check(text.split("M981").length - 1 === 2 && i1 >= 0 && i1 < i2 && i2 < i3 && i3 < i4);
  check(!gcode(stl(box(100, 100, 0, 120, 120, 2)), { printer_model: "Generic" }).includes("M981"));
});

test("slice leaves tiny overhangs alone", () => {
  const held = (tris: Triangle[], c: Settings = {}) => {
    const [r, text] = sliced(stl(tris), { ...SUPPORT, ...c });
    check(r.code === 0 && same(JSON.parse(r.out).ignored, []), r);
    return new Print(text!, { lazy: true }).lines.some(l => l.feature.startsWith("Support"));
  };
  const post = box(100, 100, 0, 110, 110, 12);
  const knob = (x: number, y: number) => [...post, ...box(109, 104, 8, 110 + x, 104 + y, 9)];
  for (const kind of ["normal(auto)", "tree(auto)"]) {
    // A narrow ledge holds itself however long it is, a wide one does not.
    check(!held(knob(0.7, 1.4), { support_type: kind }) && !held(knob(0.9, 6), { support_type: kind }) && held(knob(2.4, 4), { support_type: kind }), kind);
    // Neither does a slope, though what each layer adds to it is as narrow.
    const slope = range(4).flatMap(i => box(109, 102, 8 + 0.2 * i, 110.8 + 0.8 * i, 108, 8.2 + 0.2 * i));
    check(held([...post, ...slope], { support_type: kind }), kind);
    // A tip that starts in the air has nothing else to stand on.
    check(held([...post, ...box(112, 104, 8, 113.4, 105.4, 12), ...box(109, 104, 10, 113.4, 105.4, 12)], { support_type: kind }), kind);
  }
  check(held(knob(0.7, 1.4), { support_remove_small_overhang: "0" }) && held(knob(0.9, 6), { support_remove_small_overhang: "0" }));
});

test("slice branches meet round a wall", () => {
  // A round post with two tongues near its top, one on each side of its right side. The post bulges between
  // the two branches, so they have to go along it to become one.
  const n = 48;
  const round_: Point[] = range(n).map(i => [110 + 8 * Math.cos((2 * Math.PI * i) / n), 110 + 8 * Math.sin((2 * Math.PI * i) / n)]);
  const post = prism(round_, 30);
  const [r, text] = sliced(stl([...post, ...box(112, 114, 28, 121, 118, 30), ...box(112, 102, 28, 121, 106, 30)]), { ...SUPPORT, support_type: "tree(auto)" });
  check(r.code === 0, r);
  const islands = new Map<number, [number, number, number, number][]>();
  for (const l of new Print(text!, { lazy: true }).lines) {
    if (l.feature.startsWith("Support")) {
      const [[x0, y0], [x1, y1]] = [l.a, l.b];
      let here: [number, number, number, number] = [Math.min(x0, x1) - 0.5, Math.min(y0, y1) - 0.5, Math.max(x0, x1) + 0.5, Math.max(y0, y1) + 0.5];
      const rest: [number, number, number, number][] = [];
      for (const o of islands.get(l.layer) ?? []) {
        if (o[0] < here[2] && o[2] > here[0] && o[1] < here[3] && o[3] > here[1])
          here = [Math.min(o[0], here[0]), Math.min(o[1], here[1]), Math.max(o[2], here[2]), Math.max(o[3], here[3])];
        else rest.push(o);
      }
      islands.set(l.layer, [...rest, here]);
    }
  }
  const count = [...islands.keys()].sort((a, b) => a - b).map(k => islands.get(k)!.length);
  check(count[10] === 1 && max(count) >= 2, count);
});

test("slice fills narrow solid places along", () => {
  // A bar that is solid inside, 2.7 mm wide between its walls: long lines, not hundreds of short ones across it.
  const inside = (y: number, c: Settings = {}): [Line[], { filament_mm: number; seconds: number }] => {
    const [r, text] = sliced(stl(box(100, 100, 0, 140, 100 + y, 2)), { sparse_infill_density: "100%", wall_loops: "2", ...c });
    check(r.code === 0 && same(JSON.parse(r.out).ignored, []), r);
    const lines = new Print(text!, { lazy: true }).lines.filter(l => l.layer === 5 && (l.feature === "Internal solid infill" || l.feature === "Gap infill"));
    return [lines, JSON.parse(r.out)];
  };
  const [along, a] = inside(4.5);
  const [across, b] = inside(4.5, { detect_narrow_internal_solid_infill: "0" });
  check(along.length < 20 && across.length > 100, along.length, across.length);
  check(along.every(l => Math.abs(l.a[1] - l.b[1]) < 0.01 || Math.abs(l.a[0] - l.b[0]) < 3.3));
  check(Math.abs(a.filament_mm / b.filament_mm - 1) < 0.02 && a.seconds < b.seconds, a, b);
  // A wide place has the same lines as before.
  check(same(inside(12), inside(12, { detect_narrow_internal_solid_infill: "0" })));
});

test("slice support has a floor on the part", () => {
  // A roof over a wide foot: the support stands on the foot, and on the plate beside it.
  const shape = stl([...box(100, 100, 0, 130, 130, 2), ...box(100, 100, 2, 104, 130, 10), ...box(100, 100, 10, 145, 130, 12)]);
  const close = (kind: string, c: Settings = {}) => {
    const [r, text] = sliced(shape, { ...SUPPORT, support_type: kind, support_interface_top_layers: "2", ...c });
    check(r.code === 0 && same(JSON.parse(r.out).ignored, []), r);
    const found = new Map<number, Line[]>();
    for (const l of new Print(text!).lines)
      if (l.feature === "Support interface" && l.layer < 40) {
        if (!found.has(l.layer)) found.set(l.layer, []);
        found.get(l.layer)!.push(l);
      }
    return found;
  };
  const keys = (m: Map<number, Line[]>) => [...m.keys()].sort((a, b) => a - b);
  for (const kind of ["normal(auto)", "tree(auto)"]) {
    check(close(kind).size === 0 && close(kind, { support_interface_bottom_layers: "0" }).size === 0);
    // The foot has 10 layers, and there is one of air over it.
    const three = close(kind, { support_interface_bottom_layers: "3" });
    check(same(keys(three), [11, 12, 13]) && same(keys(close(kind, { support_interface_bottom_layers: "-1" })), [11, 12]), kind, keys(three));
    check([...three.values()].flat().every(l => l.a[0] < 131.5), kind);
    check(close(kind, { support_interface_bottom_layers: "3", support_on_build_plate_only: "1" }).size === 0);
  }
  const long = (c: Settings = {}) => sum(close("normal(auto)", { support_interface_bottom_layers: "1", ...c }).get(11)!.map(l => dist(l.a, l.b)));
  check(long({ support_bottom_interface_spacing: "0" }) > 1.8 * long());
});

test("slice moves by the offset of the nozzle", () => {
  // All of the model goes where the printer has to go for it, and nothing else changes.
  const shape = stl(box(100, 100, 0, 120, 120, 3));
  const move = (text: string, x: number, y: number) =>
    text.replace(/^(G[123] )X(\S+) Y(\S+)/gm, (_, g, mx, my) => `${g}X${(Number(mx) - x).toFixed(3)} Y${(Number(my) - y).toFixed(3)}`);
  // The time left is worked out from rounded numbers, and its mark may be a line away.
  const model = (text: string) => text.slice(text.indexOf("CHANGE_LAYER")).replace(/^M73 P.*\n/gm, "").split("; CONFIG_BLOCK_START")[0]!;
  const code: Settings = { machine_start_gcode: "G28\\nG1 X5 Y5 F3000 ; at {first_layer_print_min[0]} {first_layer_print_min[1]}" };
  const plain = gcode(shape, code);
  for (const [value, x, y] of [
    ["0x2", 0, 2],
    ["-2.5x-3.5,7x7", -2.5, -3.5],
    ["0X0", 0, 0],
    ["-20", -20, 0],
  ] as [string, number, number][]) {
    const text = gcode(shape, { extruder_offset: value, ...code });
    check(move(model(text), 0, 0) === move(model(plain), x, y), value);
    const [a, b] = [text, plain].map(t => [...t.matchAll(/G1 X5 Y5.*/g)].map(m => m[0]));
    check(same(a, b) && a!.length > 0);
  }
  // The plate is about the plastic, not about the numbers in the G-code.
  check(sliced(stl(box(100, 0.5, 0, 120, 20, 2)), { extruder_offset: "0x2", skirt_loops: "0", brim_type: "no_brim" })[0].code === 0);
  check(sliced(stl(box(100, -1.5, 0, 120, 20, 2)), { extruder_offset: "0x-2" })[0].code === 1);
});

test("slice does not pull back inside a support", () => {
  // A wide roof on trees: a way across a branch stays in it, and no branch is wider than 7 mm.
  const roof = [...box(100, 100, 0, 104, 130, 14), ...box(136, 100, 0, 140, 130, 14), ...box(100, 100, 14, 140, 130, 15)];
  const ways: Record<string, number[]> = {};
  for (const lazy of ["0", "1"]) {
    const p = new Print(gcode(stl(roof), { ...SUPPORT, support_type: "tree(auto)", reduce_infill_retraction: lazy }), { lazy: true });
    ways[lazy] = p.low
      .filter(w => [w.a, w.b].every(q => q[0] > 104.5 && q[0] < 135.5) && w.layer > 5 && w.layer < 60)
      .map(w => dist(w.a, w.b));
  }
  check(ways["0"]!.length === 0 && ways["1"]!.length > 10 && max(ways["1"]!) < 7.5, ways["0"]!.length, ways["1"]!.length, ways["1"]!.length ? max(ways["1"]!) : 0);
});

test("slice any object can be left out", () => {
  const legs = (x: number) => [...box(x, 100, 0, x + 6, 120, 4), ...box(x + 14, 100, 0, x + 20, 120, 4), ...box(x, 100, 4, x + 20, 120, 6)];
  const objects = new Map<number, Triangle[]>([
    [40, legs(100)],
    [1, legs(143)],
    [8, [...box(100, 160, 0, 112, 172, 6), ...box(116, 160, 0, 128, 172, 3)]],
    [300, box(170, 100, 0, 180, 110, 9)],
  ]);
  const tris = [...objects.entries()].flatMap(([l, ts]) => ts.map((t): [Triangle, number] => [t, l]));
  const data = (used: Iterable<number>) => {
    const keep = new Set(used);
    const chosen = tris.filter(([, l]) => keep.has(l));
    return stl(chosen.map(([t]) => t), chosen.map(([, l]) => l));
  };
  const lapse = "M622 J1\\nG1 X-48 F18000\\nM623";
  for (const more of [
    { ...SUPPORT, support_type: "tree(auto)" },
    { ...SUPPORT, z_hop_types: "Spiral Lift" },
    { brim_type: "outer_only", brim_width: "3", z_hop: "0" },
  ] as Settings[]) {
    const conf: Settings = { printer_model: "Bambu Lab A1", time_lapse_gcode: lapse, printable_area: "-60x-10,256x-10,256x256,-60x256", ...more };
    const text = gcode(data(objects.keys()), conf);
    const head = text.slice(0, text.indexOf("; HEADER_BLOCK_END"));
    check(head.includes("; model label id: 1,8,40,300\n"));
    check(
      same(
        new Set([...text.matchAll(/; start printing object, unique label id: \d+\nM624 .*/g)].map(m => m[0])),
        new Set(([
          [1, "AQ"],
          [8, "Ag"],
          [40, "BA"],
          [300, "CA"],
        ] as [number, string][]).map(([l, m]) => `; start printing object, unique label id: ${l}\nM624 ${m}AAAAAAAAA=`)),
      ),
    );
    const hop = Number(more.z_hop ?? 0.4);
    const place = (l: Line) => (l.a[0] > 140 ? 1 : 0) + 2 * (l.a[1] > 140 ? 1 : 0) + 4 * (l.a[0] > 165 ? 1 : 0);
    const spot: Record<number, number> = { 40: 0, 1: 1, 8: 2, 300: 5 };
    const full = new Print(text, { plate: [-60, -10, 256, 256], hop });
    const shape = (p: Print, keep: (l: Line) => boolean) =>
      p.lines
        .filter(keep)
        .map(l => [l.layer, l.feature, l.a, l.b, round(l.feed, 5), l.push, l.fan] as const)
        .sort((u, v) =>
          u[0] - v[0] ||
          (u[1] < v[1] ? -1 : u[1] > v[1] ? 1 : 0) ||
          u[2][0] - v[2][0] ||
          u[2][1] - v[2][1] ||
          u[3][0] - v[3][0] ||
          u[3][1] - v[3][1] ||
          u[4] - v[4] ||
          (u[5] ?? -1) - (v[5] ?? -1) ||
          u[6] - v[6],
        );
    for (const label of objects.keys()) {
      // Whatever is left out, the printer does the same with the rest: from the right height, with its fan and acceleration.
      const rest = new Print(without(text, label), { plate: [-60, -10, 256, 256], hop });
      const own = rest.lines.filter(l => place(l) === spot[label]);
      check(own.every(l => l.feature === "Brim"), label, new Set(own.map(l => l.feature)));
      check(same(shape(rest, () => true), shape(full, l => place(l) !== spot[label] || l.feature === "Brim")), label);
    }
    let nothing = text;
    for (const label of objects.keys()) nothing = without(nothing, label);
    check(nothing.includes("G1 X-48 F18000") && nothing.includes("CHANGE_LAYER"));
  }
  // One object, too many, or another printer: no labels.
  const boxes = range(65).flatMap(i => box(20 + 3 * i, 100, 0, 22 + 3 * i, 102, 1));
  for (const text of [
    gcode(data([1]), { printer_model: "Bambu Lab A1" }),
    gcode(data(objects.keys()), { printer_model: "Generic" }),
    gcode(stl(boxes, range(boxes.length).map(i => Math.floor(i / 12) + 1)), { printer_model: "Bambu Lab A1" }),
  ])
    check(!text.includes("M624") && !text.includes("label id"));
});

test("slice draws arcs", () => {
  const ring = (r: number, way: number, n: number): Point[] =>
    range(n).map(i => [120 + r * Math.cos((way * i * 2 * Math.PI) / n), 120 + r * Math.sin((way * i * 2 * Math.PI) / n)]);
  const tube = stl([...prism(ring(12, 1, 200), 2), ...prism(ring(9, -1, 200), 2)]);
  const [[plain, a], [short, b]] = ["0", "enabled"].map(v => sliced(tube, { enable_arc_fitting: v })) as [ReturnType<typeof sliced>, ReturnType<typeof sliced>];
  check(b!.includes("\nG3 ") && b!.includes("\nG2 ") && !a!.includes("\nG3 ") && !a!.includes("\nG2 "));
  const [p, q] = [new Print(a!), new Print(b!)];
  const pFeed = sum(p.lines.map(l => l.feed));
  check(Math.abs(pFeed - sum(q.lines.map(l => l.feed))) < 1e-3 * pFeed);
  check(Math.abs(JSON.parse(plain.out).seconds - JSON.parse(short.out).seconds) <= 5);
  // The walls are round, and there are far fewer commands.
  for (const l of q.lines)
    if (l.feature === "Outer wall" && l.layer)
      check(min([11.79, 9.21].map(r => Math.abs(dist(l.a, [120, 120]) - r))) < 0.013, l);
  const walls = (text: string) =>
    [...text.split("; CHANGE_LAYER")[5]!.split("FEATURE: Outer wall")[1]!.split("; FEATURE")[0]!.matchAll(/^G[123] X.* E/gm)].length;
  check(walls(b!) < walls(a!) / 5, walls(a!), walls(b!));
  // The time of the walls is about the same, whatever limits the acceleration. On an arc there are no corners to slow down at.
  const noAccel: Settings = Object.fromEntries(Object.keys(PRINTER).filter(k => k.endsWith("_acceleration")).map(k => [k, "0"]));
  for (const c of [noAccel, { machine_max_acceleration_x: "200", machine_max_acceleration_y: "200", machine_max_jerk_x: "1", machine_max_jerk_y: "1" }]) {
    const [x, y] = ["0", "1"].map(v =>
      report(tube, { enable_arc_fitting: v, slow_down_for_layer_cooling: "0", detect_narrow_internal_solid_infill: "0", ...c }).seconds,
    ) as [number, number];
    check(Math.abs(x - y) < 0.2 * x, x, y);
  }
  // What has corners keeps them.
  for (const shape of [ring(12, 1, 12), ring(3, 1, 16), [[100, 100], [120, 100], [120, 120], [100, 120]] as Point[]])
    check(!new Print(gcode(stl(prism(shape, 2)), { enable_arc_fitting: "1" })).arcs);
});

test("slice timelapse", () => {
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  const away =
    "M622 J1\\nG92 E0\\nG1 Z{max_layer_z + 0.4}\\nG1 X0 F18000\\nM400 P300\\nM971 S11 ; {layer_num} {if in_head_wrap_detect_zone}in{else}out{endif}\\nG1 X30\\nM623";
  const [r, text] = sliced(cube, { time_lapse_gcode: away });
  check(same(JSON.parse(r.out).ignored, []));
  // After the walls, before the infill, with the height of this layer. It has to work with and without pictures.
  text!.split("; CHANGE_LAYER").slice(1).forEach((layer, k) => {
    const [before, after] = layer.split("M622 J1\n") as [string, string];
    check(before.includes("FEATURE: Outer wall") && !before.includes("surface") && !before.includes("infill") && !after.includes("wall"));
    check(after.includes(`G1 Z${round(0.2 * (k + 1) + 0.4, 6)}\n`) && after.includes(`M971 S11 ; ${k} out\n`), after.slice(0, 200));
  });
  const [a, b] = [new Print(text!), new Print(text!, { skip: true })];
  check(same(a.lines, b.lines) && a.lines.length === new Print(gcode(cube)).lines.length);
  check(gcode(cube, { time_lapse_gcode: away, head_wrap_detect_zone: "110x110,130x110,130x130,110x130" }).includes("0 in\n"));
  // Without moves the nozzle goes straight on.
  const still = new Print(gcode(cube, { time_lapse_gcode: "M971 S11 C10 O0" }));
  check(same(still.lines, new Print(gcode(cube)).lines));
  const [r2, text2] = sliced(cube, { time_lapse_gcode: away, timelapse_type: "1" });
  check(same(JSON.parse(r2.out).ignored, ["timelapse_type"]) && !text2!.includes("M971"));
});

test("open mesh is counted", () => {
  const [r1] = run(stl(box(0, 0, 0, 10, 10, 2).slice(0, -1)));
  const rep = JSON.parse(r1.out);
  check(r1.code === 0 && rep.open_chains > 0 && rep.open_layers > 0);
  const [r2] = run(stl(box(0, 0, 0, 10, 10, 2)));
  check(JSON.parse(r2.out).open_chains === 0);
});

test("paths with spaces and unicode", () => {
  inFolder(d => {
    const folder = join(d, "Борис Ї й");
    mkdirSync(folder);
    writeFileSync(join(folder, "модель 1.stl"), stl(box(0, 0, 0, 10, 10, 2)));
    const r = ask(["preview", join(folder, "модель 1.stl"), join(folder, "шари.gcode")]);
    check(r.code === 0 && layers(readFileSync(join(folder, "шари.gcode"), "utf8")).length === 10);
  });
});

test("bad input is an error", () => {
  const good = stl(box(0, 0, 0, 10, 10, 2));
  const nan = new Uint8Array(good);
  new DataView(nan.buffer).setFloat32(96, NaN, true);
  for (const data of [
    new Uint8Array(0),
    new TextEncoder().encode("solid x\n"),
    good.subarray(0, -1),
    new Uint8Array(84),
    new Uint8Array([...new Uint8Array(80), 0xff, 0xff, 0xff, 0xff]),
    nan,
  ]) {
    const [r, got] = run(data);
    check(r.code === 1 && r.err && got === undefined, data.subarray(0, 20));
  }
  for (const options of [["--layer", "0"], ["--layer"], ["--width", "x"], ["--what", "5"], ["--infill", "101"], ["--infill", "-1"]])
    check(run(good, ...options)[0].code === 2);
});
