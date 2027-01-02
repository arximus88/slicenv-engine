// SPDX-License-Identifier: AGPL-3.0-or-later
// The scarf seam: `ENGINE=build/slicenv-engine-blood bun test ./blood/tools/scarf.test.ts`.
// Without the "./" bun looks for tests in the whole folder first, build included.
import { expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { inFolder } from "../../tools/tests/scene";

const ENGINE = resolve(process.env.ENGINE ?? "build/slicenv-engine-blood");
const HEIGHT = 0.2;

type Point = [number, number, number];
type Triangle = [Point, Point, Point];

/** A post with `sides` sides, or a hole in the form of one, that may get wider on the way up. */
function post(sides: number, low: number, high: number, tall: number, hole = false): Triangle[] {
  const ring = (r: number, z: number): Point[] => Array.from({ length: sides }, (_, i) => {
    const t = (2 * Math.PI * (i + 0.5)) / sides;
    return [100 + r * Math.cos(t), 100 + r * Math.sin(t), z];
  });
  const [a, b] = [ring(low, 0), ring(high, tall)];
  const out = a.flatMap((_, i): Triangle[] => {
    const j = (i + 1) % sides;
    return [[a[i], a[j], b[j]], [a[i], b[j], b[i]], [[100, 100, 0], a[j], a[i]], [[100, 100, tall], b[i], b[j]]];
  });
  return hole ? out.map(([p, q, r]) => [p, r, q]) : out;
}

const PLAIN = {
  gcode_flavor: "marlin", nozzle_diameter: 0.4, printable_area: "0x0,256x0,256x256,0x256", printable_height: 256, layer_height: 0.2,
  initial_layer_print_height: 0.2, wall_loops: 2, sparse_infill_density: "15%", top_shell_layers: 4, bottom_shell_layers: 3, line_width: 0.42,
  outer_wall_line_width: 0.42, inner_wall_line_width: 0.45, sparse_infill_line_width: 0.45, internal_solid_infill_line_width: 0.42,
  top_surface_line_width: 0, initial_layer_line_width: "125%", elefant_foot_compensation: 0, default_acceleration: 6000,
  outer_wall_acceleration: 5000, inner_wall_acceleration: 0, bridge_acceleration: "50%", initial_layer_acceleration: 500, travel_acceleration: 10000,
  travel_speed: 500, outer_wall_speed: 200, inner_wall_speed: 300, sparse_infill_speed: 270, internal_solid_infill_speed: 250,
  top_surface_speed: 180, bridge_speed: 50, initial_layer_speed: 50, initial_layer_infill_speed: 105, filament_diameter: 1.75,
  filament_flow_ratio: 1, filament_density: 1.24, filament_max_volumetric_speed: 20, retraction_length: 0.8, retraction_speed: 30,
  retraction_minimum_travel: 1, z_hop: 0.4, wipe: 1, wipe_distance: 2, fan_min_speed: 60, fan_max_speed: 80, overhang_fan_speed: 100,
  enable_overhang_bridge_fan: 1, close_fan_the_first_x_layers: 1, reduce_fan_stop_start_freq: 1, slow_down_layer_time: 0, fan_cooling_layer_time: 0,
  slow_down_for_layer_cooling: 0, slow_down_min_speed: 20, nozzle_temperature_initial_layer: 225, nozzle_temperature: 215,
  curr_bed_type: "Textured PEI Plate", textured_plate_temp_initial_layer: 65, textured_plate_temp: 60, seam_gap: 0,
  wall_sequence: "inner wall/outer wall", machine_start_gcode: "G28", machine_end_gcode: "M84", layer_change_gcode: "", seam_position: "aligned",
};
const SCARF = { seam_slope_type: "external", seam_slope_start_height: "10%", seam_slope_min_length: 10, seam_slope_steps: 10 };

function slice(model: Triangle[], more: Record<string, string | number> = {}, threads = "4") {
  return inFolder(at => {
    const raw = Buffer.alloc(84 + 50 * model.length);
    raw.writeUInt32LE(model.length, 80);
    model.forEach((t, i) => t.flat().forEach((v, k) => raw.writeFloatLE(v, 84 + 50 * i + 12 + 4 * k)));
    writeFileSync(join(at, "m.stl"), raw);
    writeFileSync(join(at, "s.txt"), Object.entries({ ...PLAIN, ...more }).map(([k, v]) => `${k} = ${v}\n`).join(""));
    const run = Bun.spawnSync([ENGINE, "slice", join(at, "m.stl"), join(at, "o.gcode"), "--settings", join(at, "s.txt")], { env: { ...process.env, BLOOD_THREADS: threads } });
    expect(run.stderr.toString()).toBe("");
    return { text: readFileSync(join(at, "o.gcode"), "utf8"), report: JSON.parse(run.stdout.toString()) };
  });
}

interface Line { from: [number, number, number]; to: [number, number, number]; e: number }

/** The lines of a feature, layer by layer. */
function lines(text: string, feature = "Outer wall"): Line[][] {
  const out: Line[][] = [];
  let [x, y, z, now] = [0, 0, 0, ""];
  for (const line of text.split("\n")) {
    if (line === "; CHANGE_LAYER") out.push([]);
    else if (line.startsWith("; FEATURE: ")) now = line.slice(11);
    else if (/^G1 /.test(line) && out.length) {
      const get = (c: string, other: number) => Number(line.match(new RegExp(`${c}(-?[\\d.]+)`))?.[1] ?? other);
      const to: [number, number, number] = [get("X", x), get("Y", y), get("Z", z)];
      const e = get("E", 0);
      if (e > 0 && now === feature && (to[0] !== x || to[1] !== y)) out.at(-1)!.push({ from: [x, y, z], to, e });
      [x, y, z] = to;
    }
  }
  return out;
}

const top = (k: number) => (k + 1) * HEIGHT;
const long = (l: Line) => Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]);
const plastic = (all: Line[]) => all.reduce((a, l) => a + l.e, 0);
const slanted = (all: Line[]) => all.filter((l) => l.from[2] !== l.to[2]);

const ROUND = post(180, 15, 15, 4);

test("the wall gets up to its height, and no plastic is missing or too much", () => {
  const usual = lines(slice(ROUND).text);
  const all = lines(slice(ROUND, SCARF).text);
  expect(all.length).toBe(20);
  const full = plastic(usual[5]) / usual[5].reduce((a, l) => a + long(l), 0);
  for (let k = 1; k < 20; k++) {
    const up = slanted(all[k]);
    expect(up[0].from[2]).toBeCloseTo(top(k) - 0.9 * HEIGHT, 3);
    expect(up.at(-1)!.to[2]).toBeCloseTo(top(k), 3);
    expect(up.reduce((a, l) => a + long(l), 0)).toBeCloseTo(10, 1);
    for (const l of up) expect(l.to[2]).toBeGreaterThan(l.from[2]);
    for (const l of all[k].slice(up.length)) expect(l.to[2]).toBeCloseTo(top(k), 3);
    expect(plastic(all[k]) / plastic(usual[k])).toBeCloseTo(1, 3);
    // Both times together there is as much as anywhere else.
    const down = all[k].slice(-up.length);
    up.forEach((l, i) => {
      expect(down[i].to.slice(0, 2)).toEqual(l.to.slice(0, 2));
      if (long(l) > 0.2) expect((l.e + down[i].e) / long(l) / full).toBeCloseTo(1, 1);
      if (i) expect(l.e / long(l)).toBeGreaterThan(up[i - 1].e / long(up[i - 1]));
    });
  }
});

test("not on the plate, and nothing changes without the setting", () => {
  const { text, report } = slice(ROUND, SCARF);
  expect(slanted(lines(text)[0])).toEqual([]);
  expect(report.ignored).not.toContain("seam_slope_type");
  // Not with toBe(), which takes minutes to show how two such texts differ.
  const moves = (text: string) => text.replace(/^;.*\n/gm, "");
  expect(moves(slice(ROUND, { ...SCARF, seam_slope_type: "none" }).text) === moves(slice(ROUND).text)).toBe(true);
});

test("holes only if all walls are asked for, inner walls only if they are", () => {
  const tube = [...post(180, 15, 15, 4), ...post(120, 8, 8, 4, true)];
  const far = (l: Line) => Math.hypot(l.to[0] - 100, l.to[1] - 100);
  const some = slanted(lines(slice(tube, SCARF).text)[6]);
  expect(some.length).toBeGreaterThan(0);
  expect(some.every((l) => far(l) > 12)).toBe(true);
  const both = slice(tube, { ...SCARF, seam_slope_type: "all" }).text;
  expect(slanted(lines(both)[6]).some((l) => far(l) < 10)).toBe(true);
  expect(slanted(lines(both, "Inner wall")[6])).toEqual([]);
  expect(slanted(lines(slice(tube, { ...SCARF, seam_slope_inner_walls: 1 }).text, "Inner wall")[6]).length).toBeGreaterThan(0);
});

test("the other way round as well", () => {
  const all = lines(slice(ROUND, { ...SCARF, wall_direction: "cw" }).text);
  expect(slanted(all[6]).length).toBeGreaterThan(0);
});

test("a corner hides a usual seam, if that is asked for", () => {
  const cube = post(4, 15, 15, 4);
  expect(slanted(lines(slice(cube, SCARF).text)[6]).length).toBeGreaterThan(0);
  const careful = { ...SCARF, seam_slope_conditional: 1, scarf_angle_threshold: 155 };
  expect(slanted(lines(slice(cube, careful).text)[6])).toEqual([]);
  expect(slanted(lines(slice(ROUND, careful).text)[6]).length).toBeGreaterThan(0);
});

test("not over the air, and not on a dot", () => {
  const wide = { ...SCARF, enable_overhang_speed: 1, overhang_2_4_speed: 50, overhang_3_4_speed: 30, overhang_4_4_speed: 10 };
  // It hangs over by 0.3 mm on each layer.
  expect(slanted(lines(slice(post(180, 8, 14, 4), wide).text)[6])).toEqual([]);
  expect(slanted(lines(slice(post(180, 8, 8.4, 4), wide).text)[6]).length).toBeGreaterThan(0);
  expect(slanted(lines(slice(post(40, 1, 1, 4), SCARF).text).flat())).toEqual([]);
});

test("all of the wall, and a short one", () => {
  const all = lines(slice(ROUND, { ...SCARF, seam_slope_entire_loop: 1 }).text)[6];
  const up = slanted(all).reduce((a, l) => a + long(l), 0);
  expect(up / all.reduce((a, l) => a + long(l), 0)).toBeCloseTo(0.5, 1);
  const small = slanted(lines(slice(post(90, 3, 3, 4), SCARF).text)[6]).reduce((a, l) => a + long(l), 0);
  expect(small).toBeCloseTo((2 * Math.PI * 2.79) / 3, 1);
});

test("does not depend on threads", () => {
  expect(slice(ROUND, SCARF, "1").text === slice(ROUND, SCARF, "8").text).toBe(true);
});
