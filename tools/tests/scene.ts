// SPDX-License-Identifier: AGPL-3.0-or-later
// What the tests share: small models, and running the engine on them. `ENGINE` is the program to test, bazel-bin/slicenv_engine
// without it. With `BLOOD=1` it is the engine in Blood, which only has to pass the tests whose name starts with `slice`, and
// not yet those in blood/tools/not-yet.ts.
import { test as bunTest, setDefaultTimeout } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join, resolve } from "path";
import { NOT_YET } from "../../blood/tools/not-yet";
import { area, layers, round, pairs, stl, type Corner, type Layer, type Line, type Point, type Triangle } from "../gcode";

setDefaultTimeout(300_000);

export const ROOT = resolve(import.meta.dir, "../..");
export const ENGINE = resolve(process.env.ENGINE ?? join(ROOT, "bazel-bin/slicenv_engine"));
export const IN_BLOOD = process.env.BLOOD === "1";

export function test(name: string, run: () => void) {
  if (IN_BLOOD && !name.startsWith("slice")) return;
  if (IN_BLOOD && NOT_YET.includes(name)) bunTest.skip(name, run);
  else bunTest(name, run);
}

export type Result = { code: number | null; out: string; err: string };

/// Runs the engine, with `more` in its environment.
export function ask(args: readonly string[], more: Record<string, string> = {}): Result {
  const r = Bun.spawnSync([ENGINE, ...args], { env: { ...process.env, ...more }, stdout: "pipe", stderr: "pipe", timeout: 60_000 });
  // On Windows a line may end with two characters.
  const text = (b: Uint8Array) => new TextDecoder().decode(b).replaceAll("\r\n", "\n");
  return { code: r.exitCode, out: text(r.stdout), err: text(r.stderr) };
}

/// Does something in a new folder, which is gone afterwards.
export function inFolder<T>(work: (folder: string) => T): T {
  const folder = mkdtempSync(join(tmpdir(), "slicenv-"));
  try {
    return work(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const FACES = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

/// A body with eight corners: four below and four above, each time counter-clockwise.
export const block = (v: readonly Corner[], hole = false): Triangle[] => FACES.map(f => (hole ? f.toReversed() : f).map(i => v[i]!) as Triangle);

export function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, hole = false): Triangle[] {
  return block([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], hole);
}

/// The sides are enough: a layer never meets a flat top.
export const prism = (points: readonly Point[], z1 = 1): Triangle[] =>
  pairs(points, true).flatMap(([[ax, ay], [bx, by]]): Triangle[] => [
    [[ax, ay, 0], [bx, by, 0], [bx, by, z1]],
    [[ax, ay, 0], [bx, by, z1], [ax, ay, z1]],
  ]);

/// A plate on two legs, so that there is a bridge.
export const table = (a = 100) => stl([...box(a, a, 0, a + 8, a + 20, 4), ...box(a + 16, a, 0, a + 24, a + 20, 4), ...box(a, a, 4, a + 24, a + 20, 8)]);

/// Turns triangles round the origin by `angle` degrees and puts them in the middle of the plate.
export function turned(tris: readonly Triangle[], angle: number): Triangle[] {
  const [s, c] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
  return tris.map(t => t.map(([x, y, z]): Corner => [128 + x * c - y * s, 128 + x * s + y * c, z]) as Triangle);
}

/// Runs `preview`: the result and the layers, if it wrote any.
export function run(data: Uint8Array, ...options: string[]): [Result, Layer[] | undefined] {
  return inFolder(d => {
    const [model, out] = [join(d, "m.stl"), join(d, "o.gcode")];
    writeFileSync(model, data);
    const r = ask(["preview", model, out, ...options]);
    return [r, existsSync(out) ? layers(readFileSync(out, "utf8")) : undefined];
  });
}

/// The areas of the walls of a layer, the smallest first.
export const areas = (layer: Layer, feature = "Outer wall") => (layer.walls[feature] ?? []).map(p => round(area(p), 2)).sort((a, b) => a - b);

export type Settings = Record<string, string | undefined>;

export const PRINTER: Settings = {
  gcode_flavor: "marlin", nozzle_diameter: "0.4", printable_area: "0x0,256x0,256x256,0x256", printable_height: "256",
  layer_height: "0.2", initial_layer_print_height: "0.2", wall_loops: "2", sparse_infill_density: "15%",
  top_shell_layers: "4", bottom_shell_layers: "3", line_width: "0.42", outer_wall_line_width: "0.42",
  inner_wall_line_width: "0.45", sparse_infill_line_width: "0.45", internal_solid_infill_line_width: "0.42",
  top_surface_line_width: "0", initial_layer_line_width: "125%", elefant_foot_compensation: "0.1",
  default_acceleration: "6000", outer_wall_acceleration: "5000", inner_wall_acceleration: "0", bridge_acceleration: "50%",
  initial_layer_acceleration: "500", travel_acceleration: "10000", travel_speed: "500", outer_wall_speed: "200",
  inner_wall_speed: "300", sparse_infill_speed: "270", internal_solid_infill_speed: "250", top_surface_speed: "180",
  bridge_speed: "50", initial_layer_speed: "50", initial_layer_infill_speed: "105", filament_diameter: "1.75",
  filament_flow_ratio: "0.98", filament_density: "1.24", filament_max_volumetric_speed: "12", retraction_length: "0.8",
  retraction_speed: "30", retraction_minimum_travel: "1", z_hop: "0.4", wipe: "1", wipe_distance: "2",
  fan_min_speed: "60", fan_max_speed: "80", overhang_fan_speed: "100", enable_overhang_bridge_fan: "1",
  close_fan_the_first_x_layers: "1", reduce_fan_stop_start_freq: "1", slow_down_layer_time: "6",
  fan_cooling_layer_time: "80", slow_down_for_layer_cooling: "1", slow_down_min_speed: "20",
  nozzle_temperature_initial_layer: "225", nozzle_temperature: "215", curr_bed_type: "Textured PEI Plate",
  textured_plate_temp_initial_layer: "65", textured_plate_temp: "60", seam_gap: "10%", wall_sequence: "inner wall/outer wall",
  machine_start_gcode: "G28 ; home\\nG1 Z5 F600", machine_end_gcode: "G1 Z{max_layer_z} F600\\nM84",
  layer_change_gcode: "M73 L{layer_num+1}",
};

/// Slower walls where they hang over the layer below.
export const HANG: Settings = { enable_overhang_speed: "1", overhang_1_4_speed: "0", overhang_2_4_speed: "50", overhang_3_4_speed: "30", overhang_4_4_speed: "10", overhang_fan_threshold: "50%", slow_down_for_layer_cooling: "0", filament_max_volumetric_speed: "30" };

/// With supports, and nothing that makes them slower.
export const SUPPORT: Settings = { enable_support: "1", support_type: "normal(auto)", support_line_width: "0.42", support_speed: "150", support_interface_speed: "80", slow_down_for_layer_cooling: "0", filament_max_volumetric_speed: "30" };

/// Runs `slice` with some settings changed, or left out if they are undefined: the result and the G-code, if it wrote any.
export function sliced(data: Uint8Array, changes: Settings = {}, more: Record<string, string> = {}): [Result, string | undefined] {
  return inFolder(d => {
    const [model, out, conf] = [join(d, "m.stl"), join(d, "o.gcode"), join(d, "s.txt")];
    writeFileSync(model, data);
    writeFileSync(conf, settings(changes));
    const r = ask(["slice", model, out, "--settings", conf], more);
    return [r, existsSync(out) ? readFileSync(out, "utf8").replaceAll("\r\n", "\n") : undefined];
  });
}

/// The text of a settings file.
export const settings = (changes: Settings) =>
  Object.entries({ ...PRINTER, ...changes }).filter(e => e[1] !== undefined).map(([k, v]) => `; ${k} = ${v}\n`).join("");

/// The G-code of `slice`, which has to work.
export function gcode(data: Uint8Array, changes: Settings = {}): string {
  const [r, text] = sliced(data, changes);
  if (r.code !== 0 || text === undefined) throw new Error(`slice failed: ${r.err}`);
  return text;
}

/// The report of `slice`.
export const report = (data: Uint8Array, changes: Settings = {}) => JSON.parse(sliced(data, changes)[0].out);

/// The printed lines of a feature on the first layer.
export const firstLayer = (p: { lines: Line[] }, feature: string) => p.lines.filter(l => l.layer === 0 && l.feature === feature);
