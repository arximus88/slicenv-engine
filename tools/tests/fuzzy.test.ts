// SPDX-License-Identifier: AGPL-3.0-or-later
// Fuzzy skin: the visible walls go a little in and out.
import { Print, check, max, min, same, stl, sum } from "../gcode";
import { box, gcode, report, sliced, test, type Settings } from "./scene";

const ROUGH: Settings = { fuzzy_skin: "external", fuzzy_skin_thickness: "0.2", fuzzy_skin_point_distance: "0.5", wall_loops: "2" };
const cube = stl(box(100, 100, 0, 120, 120, 2));
// A frame: a square hole of 10 x 10 mm in the cube, made of four bars.
const frame = stl([...box(100, 100, 0, 120, 105, 2), ...box(100, 115, 0, 120, 120, 2), ...box(100, 104, 0, 105, 116, 2), ...box(115, 104, 0, 120, 116, 2)]);
const walls = (model: Uint8Array, c: Settings = {}, feature = "Outer wall") => new Print(gcode(model, { ...ROUGH, ...c })).lines.filter(l => l.feature === feature);

/** How far the corners of lines are from the square with its middle at 110, 110 and sides of 2 `r`. */
const off = (lines: { a: number[] }[], r: number) => lines.map(l => Math.max(Math.abs(l.a[0]! - 110), Math.abs(l.a[1]! - 110)) - r);
const spread = (v: number[]) => max(v) - min(v);

test("slice makes the walls rough", () => {
  const all = walls(cube);
  const r = 10 - 0.21;
  const first = off(all.filter(l => l.layer === 0), r), high = off(all.filter(l => l.layer > 0), r);
  check(spread(first) < 0.05, spread(first));
  // Both ways, no further than asked, and about as often in as out.
  check(max(high) > 0.15 && max(high) < 0.21 && min(high) < -0.15 && min(high) > -0.21, min(high), max(high));
  check(Math.abs(sum(high) / high.length) < 0.03, sum(high) / high.length);
  check(high.length > 9 * 100, high.length);
  check(spread(off(walls(cube, { fuzzy_skin_first_layer: "1" }).filter(l => l.layer === 0), r)) > 0.25);
  for (const c of [{ fuzzy_skin: "none" }, { fuzzy_skin_thickness: "0" }]) {
    const even = spread(off(walls(cube, c).filter(l => l.layer > 0), r));
    check(even < 0.05, even);
  }
  // The same settings give the same surface.
  check(gcode(cube, ROUGH) === gcode(cube, ROUGH));
});

test("slice makes only the walls rough that are asked for", () => {
  const high = (c: Settings, feature?: string) => walls(frame, c, feature).filter(l => l.layer > 0);
  const round = (c: Settings) => high(c).filter(l => Math.max(Math.abs(l.a[0]! - 110), Math.abs(l.a[1]! - 110)) > 8);
  const hole = (c: Settings) => high(c).filter(l => Math.max(Math.abs(l.a[0]! - 110), Math.abs(l.a[1]! - 110)) < 7);
  for (const [kind, outside, inside] of [["external", true, false], ["hole", false, true], ["all", true, true], ["allwalls", true, true]] as const) {
    check(spread(off(round({ fuzzy_skin: kind }), 9.79)) > 0.25 === outside, kind);
    check(spread(off(hole({ fuzzy_skin: kind }), 5.21)) > 0.25 === inside, kind);
  }
  check(high({ fuzzy_skin: "allwalls" }, "Inner wall").length > 3 * high({ fuzzy_skin: "all" }, "Inner wall").length);
});

test("slice makes waves and bumps that go on from layer to layer", () => {
  // Waves that do not move are above each other, others go in where the layer below goes out.
  const wave = (c: Settings) => walls(cube, { fuzzy_skin_noise_type: "ripple", fuzzy_skin_ripples_per_layer: "16", ...c });
  const at = (lines: ReturnType<typeof wave>, k: number) => lines.filter(l => l.layer === k).map(l => [l.a[0]!, l.a[1]!]);
  const apart = (p: number[][], q: number[][]) => max(p.map(a => min(q.map(b => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)))));
  const still = wave({ fuzzy_skin_ripple_offset: "0%" }), turn = wave({ fuzzy_skin_ripple_offset: "50", fuzzy_skin_layers_between_ripple_offset: "2" });
  check(apart(at(still, 4), at(still, 5)) < 0.01, apart(at(still, 4), at(still, 5)));
  check(apart(at(turn, 4), at(turn, 5)) < 0.01 && apart(at(turn, 5), at(turn, 6)) > 0.2, apart(at(turn, 5), at(turn, 6)));
  for (const kind of ["perlin", "billow", "ridgedmulti"]) {
    const d = off(walls(cube, { fuzzy_skin_noise_type: kind, fuzzy_skin_scale: "3" }).filter(l => l.layer > 0), 9.79);
    check(spread(d) > 0.1 && max(d) < 0.21 && min(d) > -0.21, kind, min(d), max(d));
  }
});

test("slice keeps rough walls apart in a thin place", () => {
  // Two walls in 1 mm, with more noise than there is room for.
  const sheet = stl(box(100, 100, 0, 130, 101, 2));
  const lines = walls(sheet, { fuzzy_skin_thickness: "0.6" }).filter(l => l.layer === 5);
  const low = lines.filter(l => l.a[1]! < 100.5 && l.a[0]! > 101 && l.a[0]! < 129).map(l => l.a[1]!);
  const high = lines.filter(l => l.a[1]! > 100.5 && l.a[0]! > 101 && l.a[0]! < 129).map(l => l.a[1]!);
  check(min(high) - max(low) > 0.09 && min(low) < 99.9 && max(high) > 101.1, max(low), min(high));
});

test("slice keeps the corners of rough walls, and parts apart", () => {
  // Points far from each other, and still one near each corner.
  const lines = walls(cube, { fuzzy_skin_thickness: "0.1", fuzzy_skin_point_distance: "3" }).filter(l => l.layer === 5);
  for (const x of [100.21, 119.79]) for (const y of [100.21, 119.79]) {
    const d = min(lines.map(l => Math.hypot(l.a[0]! - x, l.a[1]! - y)));
    check(d < 0.12, x, y, d);
  }
  check(spread(off(lines, 9.79)) > 0.05);
  // Two parts with 0.3 mm between them do not get stuck to each other.
  const two = walls(stl([...box(100, 100, 0, 110, 110, 2), ...box(110.3, 100, 0, 120, 110, 2)]), { fuzzy_skin_thickness: "0.6" }).filter(l => l.layer > 0 && l.a[1]! > 101 && l.a[1]! < 109);
  const left = max(two.filter(l => l.a[0]! < 110.15 && l.a[0]! > 108).map(l => l.a[0]!)), right = min(two.filter(l => l.a[0]! > 110.15 && l.a[0]! < 112).map(l => l.a[0]!));
  check(right - left > 0.41, left, right);
});

test("slice says what it does not know of fuzzy skin", () => {
  check(same(report(cube, { ...ROUGH, fuzzy_skin_mode: "displacement", fuzzy_skin_noise_type: "perlin" }).ignored, []));
  check(same(report(cube, { ...ROUGH, fuzzy_skin_mode: "extrusion", fuzzy_skin_noise_type: "voronoi" }).ignored.toSorted(), ["fuzzy_skin_mode", "fuzzy_skin_noise_type"]));
  check(same(report(cube, { ...ROUGH, fuzzy_skin: "painted" }).ignored, ["fuzzy_skin"]));
  check(sliced(cube, { ...ROUGH, fuzzy_skin_octaves: "0" })[0].code === 1);
});
