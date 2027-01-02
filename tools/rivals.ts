#!/usr/bin/env bun
// SPDX-License-Identifier: AGPL-3.0-or-later
const ABOUT = `Slices the same models with other slicers and with both engines here, and measures all G-code in one way.

    tools/rivals.ts slice MODELS OUT --engine NAME=COMMAND ... [--support] [--runs N] [--only TEXT] [--timeout S]
    tools/rivals.ts measure MODELS OUT [--support] [--jobs N] [--only NAME]
    tools/rivals.ts table OUT [--names]

MODELS is a folder of binary STL files that already stand on a plate of 256 x 256 mm. NAME is one of rattle, blood,
orca, bambu, prusa and cura, or one of them with a suffix (orca-2.4). COMMAND starts that program; for cura it has to
have "-j .../fdmprinter.def.json" at the end. Programs run with a home folder of their own, inside OUT.

Everybody gets the settings of BASE under its own names. What not all of them have is off: arcs, a slower speed on
overhangs, one wall on top and the compensation of the first layer. Nobody's own estimate is used: the time comes from
one planner here, with the limits of a Bambu Lab A1. "table" leaves out a model for everybody if one engine failed on
it, and says so. The names of the models are only printed with --names.`;

import { availableParallelism } from "node:os";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

type Value = string | number | boolean;
type Settings = Record<string, Value>;

// As in "0.20mm Standard" for the A1, under OrcaSlicer's names.
const BASE: Settings = {
  layer_height: 0.2, initial_layer_print_height: 0.2, wall_loops: 2, top_shell_layers: 5, bottom_shell_layers: 3, top_shell_thickness: 0,
  bottom_shell_thickness: 0, sparse_infill_density: "15%", sparse_infill_pattern: "grid", line_width: 0.42, outer_wall_line_width: 0.42,
  inner_wall_line_width: 0.45, sparse_infill_line_width: 0.45, internal_solid_infill_line_width: 0.42, top_surface_line_width: 0.42,
  initial_layer_line_width: 0.5, support_line_width: 0.42, outer_wall_speed: 200, inner_wall_speed: 300, sparse_infill_speed: 270,
  internal_solid_infill_speed: 250, top_surface_speed: 200, gap_infill_speed: 250, bridge_speed: 50, internal_bridge_speed: 75,
  initial_layer_speed: 50, initial_layer_infill_speed: 105, travel_speed: 700, initial_layer_travel_speed: "100%", support_speed: 150,
  support_interface_speed: 80, small_perimeter_speed: "50%", small_perimeter_threshold: 0, enable_overhang_speed: 0, default_acceleration: 6000,
  outer_wall_acceleration: 5000, inner_wall_acceleration: 6000, top_surface_acceleration: 2000, bridge_acceleration: 3000,
  sparse_infill_acceleration: 6000, internal_solid_infill_acceleration: 6000, initial_layer_acceleration: 500, travel_acceleration: 6000,
  initial_layer_travel_acceleration: 6000, default_jerk: 0, seam_gap: "10%", wall_generator: "classic", wall_sequence: "inner wall/outer wall",
  seam_position: "aligned", top_surface_pattern: "monotonic", bottom_surface_pattern: "monotonic", internal_solid_infill_pattern: "monotonic",
  only_one_wall_top: 0, elefant_foot_compensation: 0, precise_outer_wall: 0, enable_arc_fitting: 0, resolution: 0.012, gap_fill_target: "everywhere",
  infill_wall_overlap: "15%", top_bottom_infill_wall_overlap: "25%", detect_thin_wall: 0, ensure_vertical_shell_thickness: "ensure_all",
  reduce_infill_retraction: 1, minimum_sparse_infill_area: 15, infill_anchor: "400%", infill_anchor_max: 20, xy_contour_compensation: 0,
  xy_hole_compensation: 0, skirt_loops: 0, brim_type: "no_brim", brim_width: 0, enable_prime_tower: 0, print_sequence: "by layer", exclude_object: 0,
  seam_slope_type: "none", ironing_type: "no ironing", enable_support: 0, support_type: "tree(auto)", support_style: "default",
  support_threshold_angle: 30, support_top_z_distance: 0.2, support_bottom_z_distance: 0.2, support_object_xy_distance: 0.35,
  support_interface_top_layers: 2, support_interface_bottom_layers: 0, support_interface_spacing: 0.5, support_base_pattern_spacing: 2.5,
  support_on_build_plate_only: 0,
};
const FILAMENT: Settings = {
  filament_type: "PLA", filament_diameter: 1.75, filament_density: 1.24, filament_flow_ratio: 1, filament_max_volumetric_speed: 21,
  nozzle_temperature: 220, nozzle_temperature_initial_layer: 220, textured_plate_temp: 65, textured_plate_temp_initial_layer: 65, hot_plate_temp: 65,
  hot_plate_temp_initial_layer: 65, fan_min_speed: 60, fan_max_speed: 80, fan_cooling_layer_time: 80, close_fan_the_first_x_layers: 1,
  overhang_fan_speed: 100, enable_overhang_bridge_fan: 1, reduce_fan_stop_start_freq: 1, slow_down_for_layer_cooling: 1, slow_down_layer_time: 6,
  slow_down_min_speed: 20,
};
// The fastest speed, acceleration and jerk of X, Y, Z and E.
const LIMITS = { x: [500, 6000, 9], y: [500, 6000, 9], z: [30, 1500, 3], e: [30, 5000, 3] } as const;
const MACHINE: Settings = {
  printer_technology: "FFF", gcode_flavor: "marlin", nozzle_diameter: 0.4, printable_area: "0x0,256x0,256x256,0x256", printable_height: 256,
  retraction_length: 0.8, retraction_speed: 30, deretraction_speed: 30, retraction_minimum_travel: 1, z_hop: 0.4, z_hop_types: "Normal Lift",
  wipe: 1, wipe_distance: 2, retract_before_wipe: "0%", retract_when_changing_layer: 1, use_relative_e_distances: 1, machine_start_gcode: "G28",
  machine_end_gcode: "M84", layer_change_gcode: "", before_layer_change_gcode: "G92 E0", change_filament_gcode: "",
  curr_bed_type: "Textured PEI Plate", machine_max_speed_x: 500, machine_max_acceleration_x: 6000, machine_max_jerk_x: 9, machine_max_speed_y: 500,
  machine_max_acceleration_y: 6000, machine_max_jerk_y: 9, machine_max_speed_z: 30, machine_max_acceleration_z: 1500, machine_max_jerk_z: 3,
  machine_max_speed_e: 30, machine_max_acceleration_e: 5000, machine_max_jerk_e: 3, machine_max_acceleration_extruding: 12000,
  machine_max_acceleration_retracting: 5000, machine_max_acceleration_travel: 6000,
};

const PRUSA: Settings = {
  "gcode-flavor": "marlin2", "nozzle-diameter": 0.4, "bed-shape": "0x0,256x0,256x256,0x256", "max-print-height": 256, "layer-height": 0.2,
  "first-layer-height": 0.2, perimeters: 2, "top-solid-layers": 5, "bottom-solid-layers": 3, "fill-density": "15%", "solid-infill-below-area": 15,
  "infill-anchor": "400%", "infill-anchor-max": 20, "fill-pattern": "grid", "extrusion-width": 0.42, "external-perimeter-extrusion-width": 0.42,
  "perimeter-extrusion-width": 0.45, "infill-extrusion-width": 0.45, "solid-infill-extrusion-width": 0.42, "top-infill-extrusion-width": 0.42,
  "first-layer-extrusion-width": 0.5, "support-material-extrusion-width": 0.42, "external-perimeter-speed": 200, "perimeter-speed": 300,
  "infill-speed": 270, "solid-infill-speed": 250, "top-solid-infill-speed": 200, "gap-fill-speed": 250, "bridge-speed": 50, "over-bridge-speed": 0,
  "first-layer-speed": 50, "first-layer-infill-speed": 105, "travel-speed": 700, "support-material-speed": 150,
  "support-material-interface-speed": 80, "small-perimeter-speed": "50%", "default-acceleration": 6000, "external-perimeter-acceleration": 5000,
  "perimeter-acceleration": 6000, "top-solid-infill-acceleration": 2000, "bridge-acceleration": 3000, "infill-acceleration": 6000,
  "solid-infill-acceleration": 6000, "first-layer-acceleration": 500, "travel-acceleration": 6000, "perimeter-generator": "classic",
  "seam-position": "aligned", "top-fill-pattern": "monotonic", "bottom-fill-pattern": "monotonic", "top-one-perimeter-type": "none",
  "elefant-foot-compensation": 0, "arc-fitting": "disabled", "gcode-resolution": 0.012, "infill-overlap": "15%",
  "ensure-vertical-shell-thickness": "enabled", skirts: 0, "brim-width": 0, "brim-type": "no_brim", "support-material-style": "organic",
  "support-material-threshold": 30, "support-material-contact-distance": 0.2, "support-material-xy-spacing": 0.35,
  "support-material-interface-layers": 2, "support-material-bottom-interface-layers": 0, "support-material-interface-spacing": 0.5,
  "support-material-spacing": 2.5, "filament-diameter": 1.75, "filament-density": 1.24, "extrusion-multiplier": 1,
  "filament-max-volumetric-speed": 21, temperature: 220, "first-layer-temperature": 220, "bed-temperature": 65, "first-layer-bed-temperature": 65,
  "min-fan-speed": 60, "max-fan-speed": 80, "fan-below-layer-time": 80, "slowdown-below-layer-time": 6, "min-print-speed": 20, "retract-length": 0.8,
  "retract-speed": 30, "deretract-speed": 30, "retract-before-travel": 1, "retract-lift": 0.4, "retract-before-wipe": "0%", "start-gcode": "G28",
  "end-gcode": "M84", "before-layer-gcode": "G92 E0", "machine-limits-usage": "time_estimate_only",
};
const PRUSA_FLAGS = ["--use-relative-e-distances", "--wipe", "--retract-layer-change", "--cooling", "--gap-fill-enabled", "--only-retract-when-crossing-perimeters"];

// What these leave open follows from the formulas in Cura's own definition of a printer. It has no limit for the flow of a
// nozzle, so 233 mm/s is the speed at which a line of 0.45 mm gets to 21 mm3/s in its way of counting.
const CURA: Settings = {
  machine_width: 256, machine_depth: 256, machine_height: 256, machine_center_is_zero: false, center_object: false, machine_heated_bed: true,
  machine_gcode_flavor: "RepRap (Marlin/Sprinter)", machine_nozzle_size: 0.4, machine_start_gcode: "G28", machine_end_gcode: "M84",
  material_print_temp_prepend: true, relative_extrusion: true, material_diameter: 1.75, layer_height: 0.2, layer_height_0: 0.2, wall_line_count: 2,
  top_layers: 5, bottom_layers: 3, initial_bottom_layers: 3, line_width: 0.42, wall_line_width_0: 0.42, wall_line_width_x: 0.45,
  skin_line_width: 0.42, infill_line_width: 0.45, support_line_width: 0.42, initial_layer_line_width_factor: 119, infill_sparse_density: 15,
  infill_pattern: "grid", infill_overlap: 15, min_infill_area: 15, zig_zaggify_infill: true, skin_monotonic: true, inset_direction: "inside_out",
  z_seam_type: "sharpest_corner", speed_wall_0: 200, speed_wall_x: 233, speed_infill: 233, speed_topbottom: 250, speed_roofing: 200,
  roofing_layer_count: 1, roofing_monotonic: true, speed_layer_0: 50, speed_print_layer_0: 50, speed_travel: 700, speed_travel_layer_0: 700,
  speed_support: 150, speed_support_infill: 150, speed_support_interface: 80, bridge_settings_enabled: true, bridge_wall_speed: 50,
  bridge_skin_speed: 50, speed_slowdown_layers: 1, acceleration_enabled: true, acceleration_travel_enabled: true, acceleration_print: 6000,
  acceleration_wall_0: 5000, acceleration_wall_x: 6000, acceleration_infill: 6000, acceleration_topbottom: 6000, acceleration_roofing: 2000,
  acceleration_layer_0: 500, acceleration_print_layer_0: 500, acceleration_travel: 6000, acceleration_travel_layer_0: 6000, jerk_enabled: false,
  retraction_enable: true, retraction_amount: 0.8, retraction_speed: 30, retraction_min_travel: 1, retraction_hop_enabled: true, retraction_hop: 0.4,
  speed_z_hop: 30, cool_fan_speed: 80, cool_fan_speed_min: 60, cool_min_layer_time: 6, cool_min_speed: 20, adhesion_type: "none",
  material_print_temperature: 220, material_print_temperature_layer_0: 220, material_bed_temperature: 65, material_bed_temperature_layer_0: 65,
  material_flow: 100, meshfix_maximum_deviation: 0.012, meshfix_maximum_extrusion_area_deviation: 50, support_structure: "tree",
  support_type: "everywhere", support_angle: 60, support_z_distance: 0.2, support_top_distance: 0.2, support_bottom_distance: 0.2,
  support_xy_distance: 0.35, support_interface_enable: true, support_roof_enable: true, support_bottom_enable: false, support_roof_height: 0.4,
  support_roof_density: 46, prime_blob_enable: false,
};

// --- Cura's formulas, which CuraEngine leaves to the program round it ---

type Scope = (name: string) => any;
type Code = (scope: Scope) => any;

/** Python's idea of what is true. */
const truth = (v: any) => (Array.isArray(v) ? v.length > 0 : v instanceof Set ? v.size > 0 : Boolean(v));
const same = (a: any, b: any) => (typeof a === "boolean" || typeof b === "boolean" ? Number(a) === Number(b) : a === b);
const inside = (a: any, b: any) => (typeof b === "string" ? b.includes(a) : [...b].some((x) => same(a, x)));

const TWO: Record<string, [number, (a: any, b: any) => any]> = {
  "==": [4, same], "!=": [4, (a, b) => !same(a, b)], "<": [4, (a, b) => a < b], ">": [4, (a, b) => a > b], "<=": [4, (a, b) => a <= b], ">=": [4, (a, b) => a >= b],
  in: [4, inside], "not in": [4, (a, b) => !inside(a, b)], "+": [5, (a, b) => a + b], "-": [5, (a, b) => a - b], "*": [6, (a, b) => a * b], "/": [6, (a, b) => a / b],
  "//": [6, (a, b) => Math.floor(a / b)], "%": [6, (a, b) => a - b * Math.floor(a / b)], "**": [8, (a, b) => a ** b],
};

/** The part of Python that the formulas are written in. */
function python(text: string): Code {
  const words = text.match(/\d+\.?\d*(?:e-?\d+)?|\.\d+|\w+|'[^']*'|"[^"]*"|\*\*|\/\/|[=!<>]=|\S/g) ?? [];
  let i = 0;
  const take = (word: string) => words[i] === word && (i++, true);
  const need = (word: string) => {
    if (!take(word)) throw new Error(`${word} expected, not ${words[i]}, in ${text}`);
  };
  const choice = (): Code => {
    const yes = binary(1);
    if (!take("if")) return yes;
    const when = binary(1);
    need("else");
    const no = choice();
    return (s) => (truth(when(s)) ? yes(s) : no(s));
  };
  const binary = (least: number): Code => {
    let left: Code;
    if (least <= 3 && take("not")) {
      const a = binary(3);
      left = (s) => !truth(a(s));
    } else left = unary();
    for (;;) {
      const a = left;
      if (words[i] === "or" && least <= 1) {
        i++;
        const b = binary(2);
        left = (s) => { const v = a(s); return truth(v) ? v : b(s); };
      } else if (words[i] === "and" && least <= 2) {
        i++;
        const b = binary(3);
        left = (s) => { const v = a(s); return truth(v) ? b(s) : v; };
      } else {
        const name = words[i] === "not" && words[i + 1] === "in" ? "not in" : words[i];
        const two = name && Object.hasOwn(TWO, name) ? TWO[name] : undefined;
        if (!two || two[0] < least) return left;
        i += name === "not in" ? 2 : 1;
        const b = binary(two[0] + 1);
        left = (s) => two[1](a(s), b(s));
      }
    }
  };
  const unary = (): Code => {
    if (take("-")) {
      const a = binary(7);
      return (s) => -a(s);
    }
    let value = atom();
    for (;;) {
      const a = value;
      if (take("(")) {
        const args = list(")");
        value = (s) => a(s)(...args(s));
      } else if (take("[")) {
        const at = choice();
        need("]");
        value = (s) => { const v = a(s), k = at(s); return v[k < 0 ? v.length + k : k]; };
      } else if (take(".")) {
        const name = words[i++];
        value = (s) => a(s)[name];
      } else return value;
    }
  };
  /** Things with commas, or `x for name in y if z`. */
  const list = (end: string): Code => {
    const all: Code[] = [];
    while (!take(end)) {
      all.push(choice());
      if (take("for")) {
        const name = words[i++];
        need("in");
        const from = binary(1);
        const when = take("if") ? binary(1) : () => true;
        take(",");
        need(end);
        return (s) => {
          const out: any[] = [];
          for (const v of from(s)) {
            const own: Scope = (n) => (n === name ? v : s(n));
            if (truth(when(own))) out.push(all[0](own));
          }
          return end === ")" ? [out] : out;
        };
      }
      if (words[i] !== end) need(",");
    }
    return (s) => all.map((f) => f(s));
  };
  const atom = (): Code => {
    const word = words[i++];
    if (word === undefined) throw new Error(`${text} ends too early`);
    if (/^[\d.]/.test(word)) return () => Number(word);
    if (/^['"]/.test(word)) return () => word.slice(1, -1);
    if (word === "[") return list("]");
    if (word === "{") {
      const all = list("}");
      return (s) => new Set(all(s));
    }
    if (word === "(") {
      const all: Code[] = [choice()];
      let many = false;
      while (take(",")) {
        many = true;
        if (words[i] !== ")") all.push(choice());
      }
      need(")");
      return many ? (s) => all.map((f) => f(s)) : all[0];
    }
    if (word === "True" || word === "False") return () => word === "True";
    if (word === "None") return () => null;
    return (s) => s(word);
  };
  const out = choice();
  if (i < words.length) throw new Error(`${words[i]} left over in ${text}`);
  return out;
}

const flat = (args: any[]) => (args.length === 1 && typeof args[0] !== "number" ? [...args[0]] : args);
/** Halves go to the even number. */
const even = (v: number) => (Math.abs(v % 1) === 0.5 ? 2 * Math.round(v / 2) : Math.round(v));
const PYTHON: Record<string, any> = {
  math: { pi: Math.PI, ceil: Math.ceil, floor: Math.floor, sqrt: Math.sqrt, tan: Math.tan, sin: Math.sin, cos: Math.cos, atan: Math.atan, radians: (v: number) => (v * Math.PI) / 180, degrees: (v: number) => (v * 180) / Math.PI, log: Math.log, inf: Infinity },
  max: (...a: any[]) => flat(a).reduce((x, y) => (y > x ? y : x)), min: (...a: any[]) => flat(a).reduce((x, y) => (y < x ? y : x)),
  round: (v: number, n = 0) => (n ? Number(v.toFixed(n)) : even(v)), int: (v: any) => Math.trunc(Number(v)), float: Number, abs: Math.abs, str: String, len: (v: any) => [...v].length,
  sum: (v: any) => [...v].reduce((x: number, y: any) => x + Number(y), 0), any: (v: any) => [...v].some(truth), all: (v: any) => [...v].every(truth), set: (v: any) => new Set(v), map: (f: any, v: any) => [...v].map((x) => f(x)),
  defaultExtruderPosition: () => 0, anyExtruderNrWithOrDefault: () => 0, anyExtruderWithMaterial: () => 0,
};

/** All settings of Cura with its formulas worked out. */
export function curaSettings(definition: string, support: boolean, loud = false): Record<string, string> {
  const nodes: Record<string, any> = {};
  const walk = (tree: Record<string, any>) => {
    for (const [name, node] of Object.entries(tree)) {
      nodes[name] = node;
      walk(node.children ?? {});
    }
  };
  for (const name of ["fdmprinter.def.json", "fdmextruder.def.json"]) walk(JSON.parse(readFileSync(join(dirname(definition), name), "utf8")).settings);
  const known: Record<string, any> = { ...CURA, support_enable: support };
  const busy = new Set<string>();
  const get = (name: string): any => {
    if (!Object.hasOwn(known, name)) {
      const node = nodes[name];
      let value = node.default_value;
      if (typeof node.value === "string" && !busy.has(name)) {
        busy.add(name);
        try {
          value = python(node.value)(scope);
        } finally {
          busy.delete(name);
        }
      } else if (node.value !== undefined && typeof node.value !== "string") value = node.value;
      known[name] = value;
    }
    return known[name];
  };
  const own: Record<string, any> = { extruderValue: (_: any, n: string) => get(n), extruderValues: (n: string) => [get(n)], resolveOrValue: get, valueFromContainer: get, extruderValueFromContainer: (_: any, n: string) => get(n) };
  const scope: Scope = (name) => {
    if (Object.hasOwn(own, name)) return own[name];
    if (Object.hasOwn(PYTHON, name)) return PYTHON[name];
    if (Object.hasOwn(nodes, name)) return get(name);
    throw new Error(`unknown name ${name}`);
  };
  for (const [name, node] of Object.entries(nodes)) {
    if (node.type === "category") continue;
    try {
      get(name);
    } catch (error) {
      // A formula about a second extruder.
      known[name] = node.default_value;
      if (loud) console.error(name, String(error));
    }
  }
  return Object.fromEntries(Object.entries(known).filter(([, v]) => v !== null && v !== undefined).map(([n, v]) => [n, Array.isArray(v) ? `[${v.join(", ")}]` : String(v)]));
}

// --- Slicing ---

const PLAIN = new Set(["printable_height", "gcode_flavor", "printer_technology", "use_relative_e_distances", "curr_bed_type"]);

/** What to start, and where its G-code will be. */
function command(name: string, program: string[], model: string, out: string, home: string, support: boolean): [string[], string] {
  const kind = name.split("-")[0];
  const target = `${out}.gcode`;
  if (kind === "rattle" || kind === "blood") {
    const all = { ...BASE, ...FILAMENT, ...MACHINE, enable_support: Number(support) };
    writeFileSync(join(home, "settings.txt"), Object.entries(all).map(([k, v]) => `${k} = ${v}\n`).join(""));
    return [[...program, "slice", model, target, "--settings", join(home, "settings.txt")], target];
  }
  if (kind === "orca" || kind === "bambu") {
    const process: Settings = { ...BASE, enable_support: Number(support) };
    if (kind === "bambu") process.ensure_vertical_shell_thickness = "enabled";
    for (const [part, values] of Object.entries({ machine: MACHINE, process, filament: FILAMENT })) {
      const title = part === "machine" ? "Bambu Lab A1 0.4 nozzle" : `rivals ${part}`;
      const file: Record<string, string | string[]> = {};
      for (const [k, v] of Object.entries(values)) file[k] = k === "printable_area" ? String(v).split(",") : part === "process" || PLAIN.has(k) || k.endsWith("_gcode") ? String(v) : [String(v)];
      Object.assign(file, { type: part, name: title, from: "system", version: "2.0.0.0", instantiation: "true" });
      file[{ machine: "printer_settings_id", process: "print_settings_id", filament: "filament_settings_id" }[part]!] = part === "filament" ? [title] : title;
      if (part !== "machine") file.compatible_printers = ["Bambu Lab A1 0.4 nozzle"];
      writeFileSync(join(home, `${part}.json`), JSON.stringify(file, null, 1));
    }
    mkdirSync(`${out}.d`, { recursive: true });
    return [[...program, "--arrange", "0", "--orient", "0", "--load-settings", `${home}/machine.json;${home}/process.json`, "--load-filaments", `${home}/filament.json`, "--slice", "0", "--outputdir", `${out}.d`, model], `${out}.d/plate_1.gcode`];
  }
  if (kind === "prusa") {
    const flags = [...Object.entries(PRUSA).map(([k, v]) => `--${k}=${v}`), ...PRUSA_FLAGS, ...(support ? ["--support-material", "--support-material-auto"] : [])];
    return [[...program, "--datadir", home, "--export-gcode", "--dont-arrange", ...flags, "--output", target, model], target];
  }
  if (kind === "cura") {
    const file = program.at(-1)!;
    const all = Object.entries(curaSettings(file, support)).flatMap(([k, v]) => ["-s", `${k}=${v}`]);
    const place = ["extruder_nr=0", "mesh_position_x=-128", "mesh_position_y=-128", "mesh_position_z=0"].flatMap((v) => ["-s", v]);
    return [[...program.slice(0, -2), "slice", "-j", file, ...all, "-e0", "-j", join(dirname(file), "fdmextruder.def.json"), ...all, "-l", model, ...place, "-o", target], target];
  }
  throw new Error(`unknown engine ${name}`);
}

type Row = Record<string, number> & { error?: string };
type Rows = Record<string, Record<string, Row>>;

const load = (out: string): Rows => (existsSync(join(out, "slices.json")) ? JSON.parse(readFileSync(join(out, "slices.json"), "utf8")) : {});
const save = (out: string, rows: Rows) => writeFileSync(join(out, "slices.json"), JSON.stringify(rows, null, 1));
const size = (path: string) => (existsSync(path) ? statSync(path).size : 0);

async function sliceAll(models: string, out: string, engines: [string, string[]][], support: boolean, runs: number, timeout: number, only?: string) {
  mkdirSync(out, { recursive: true });
  const done = load(out);
  const files = readdirSync(models).filter((f) => f.endsWith(".stl") && (!only || f.includes(only))).sort((a, b) => size(join(models, a)) - size(join(models, b)));
  for (const [turn, file] of files.entries()) {
    const title = basename(file, ".stl");
    // Somebody else is first each time.
    const first = turn % engines.length;
    for (const [name, program] of [...engines.slice(first), ...engines.slice(0, first)]) {
      const home = join(out, "home", name);
      mkdirSync(home, { recursive: true });
      mkdirSync(join(out, name), { recursive: true });
      const at = join(out, name, title);
      const [what, target] = command(name, program, join(models, file), at, home, support);
      let best: Row | undefined;
      for (let run = 0; run < runs; run++) {
        rmSync(target, { force: true });
        const start = performance.now();
        const child = Bun.spawn(what, { cwd: home, env: { PATH: process.env.PATH, HOME: home, LC_ALL: "C", TMPDIR: home }, stdout: "pipe", stderr: "pipe", timeout: timeout * 1000 });
        const [says, errors, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
        const wall = (performance.now() - start) / 1000;
        const used = child.resourceUsage()!;
        if (!size(target)) {
          best = { error: `${code}: ${(errors + says).slice(-400)}` } as Row;
          break;
        }
        if (!best || wall < best.wall) best = { wall, cpu: Number(used.cpuTime.total) / 1e6, memory: used.maxRSS, bytes: size(target) } as Row;
      }
      if (!best!.error && target !== `${at}.gcode`) renameSync(target, `${at}.gcode`);
      rmSync(`${at}.d`, { recursive: true, force: true });
      (done[title] ??= {})[name] = best!;
      save(out, done);
    }
  }
}

// --- Measuring ---

const TAU = 2 * Math.PI;
/** The numbers of a move: where from and where to, E, speed, acceleration, and 1 for a support. */
const X0 = 0, Y0 = 1, Z0 = 2, X1 = 3, Y1 = 4, Z1 = 5, E = 6, SPEED = 7, PUSH = 8, PROP = 9, FIELDS = 10;

class Moves {
  all = new Float64Array(FIELDS * 65536);
  end = 0;
  add(...move: number[]) {
    if (this.end + FIELDS > this.all.length) {
      const more = new Float64Array(2 * this.all.length);
      more.set(this.all);
      this.all = more;
    }
    this.all.set(move, this.end);
    this.end += FIELDS;
  }
}

/** The number after a letter in a line of G-code. */
function word(line: string, letter: string): number | undefined {
  const at = line.indexOf(letter, 2);
  return at < 0 ? undefined : Number.parseFloat(line.slice(at + 1, at + 20));
}

export function read(text: string): Moves {
  const out = new Moves();
  let [x, y, z, e, feed] = [Number.NaN, Number.NaN, 0, 0, 50];
  let [push, carry] = [6000, 6000];
  let [relative, started, support] = [true, false, false];
  for (let from = 0; from < text.length; ) {
    let to = text.indexOf("\n", from);
    if (to < 0) to = text.length;
    let line = text.slice(from, to);
    from = to + 1;
    if (line[0] === ";") {
      // Orca and Bambu Studio | PrusaSlicer | Cura
      if (line.startsWith("; CHANGE_LAYER") || line.startsWith(";LAYER_CHANGE") || line.startsWith(";LAYER:")) started = true;
      else if (line.startsWith("; FEATURE:") || line.startsWith(";TYPE:")) support = /support/i.test(line);
      continue;
    }
    const note = line.indexOf(";");
    if (note >= 0) line = line.slice(0, note);
    const code = line.split(" ", 1)[0].trim();
    const arc = code === "G2" || code === "G3";
    if (code === "G1" || code === "G0" || arc) {
      feed = (word(line, "F") ?? feed * 60) / 60;
      const [u, v, w] = [word(line, "X") ?? x, word(line, "Y") ?? y, word(line, "Z") ?? z];
      let fed = word(line, "E") ?? (relative ? 0 : e);
      if (!relative) [fed, e] = [fed - e, fed];
      if (started && !Number.isNaN(u) && !Number.isNaN(v)) {
        const [p, q] = [Number.isNaN(x) ? u : x, Number.isNaN(y) ? v : y];
        const moved = p !== u || q !== v;
        const rest = [feed, fed > 0 && (moved || arc) ? push : carry, Number(support)];
        if (arc) {
          // Bambu Studio draws the rings of a tree with arcs in any case, and some lift the nozzle with one. Here they are short lines.
          const [cx, cy] = [p + (word(line, "I") ?? 0), q + (word(line, "J") ?? 0)];
          const [r, start] = [Math.hypot(p - cx, q - cy), Math.atan2(q - cy, p - cx)];
          const turn = (Math.atan2(v - cy, u - cx) - start) * (code === "G3" ? 1 : -1);
          const angle = ((((turn % TAU) + TAU) % TAU) || TAU) * (code === "G3" ? 1 : -1);
          const n = Math.max(1, Math.ceil(Math.abs(angle) / Math.max(0.02, Math.min(0.5, Math.sqrt(0.04 / r)))));
          let [a, b] = [p, q];
          for (let i = 1; i <= n; i++) {
            const t = start + (angle * i) / n;
            const [c, d] = i === n ? [u, v] : [cx + r * Math.cos(t), cy + r * Math.sin(t)];
            out.add(a, b, z + ((w - z) * (i - 1)) / n, c, d, z + ((w - z) * i) / n, fed / n, ...rest);
            [a, b] = [c, d];
          }
        } else if (moved || w !== z || fed) out.add(p, q, z, u, v, w, fed, ...rest);
      }
      [x, y, z] = [u, v, w];
    } else if (code === "M204") {
      const both = word(line, "S");
      push = word(line, "P") ?? both ?? push;
      carry = word(line, "T") ?? both ?? carry;
    } else if (code === "M83") relative = true;
    else if (code === "M82") relative = false;
    else if (code === "G92") e = word(line, "E") ?? e;
  }
  return out;
}

/** Time of the moves with trapezoids, jerk and a look at what comes next, as in Marlin with classic jerk. */
export function seconds(moves: Moves): number {
  const { all, end } = moves;
  const n = end / FIELDS;
  const [long, top, pull, entry] = [new Float64Array(n), new Float64Array(n), new Float64Array(n), new Float64Array(n + 1)];
  const limits = Object.values(LIMITS);
  let last = [0, 0, 0, 0];
  let fast = 0;
  for (let i = 0; i < n; i++) {
    const m = i * FIELDS;
    const way = [all[m + X1] - all[m + X0], all[m + Y1] - all[m + Y0], all[m + Z1] - all[m + Z0], all[m + E]];
    const length = Math.hypot(way[0], way[1], way[2]) || Math.abs(way[3]);
    let [speed, push] = [all[m + SPEED], all[m + PUSH]];
    for (let k = 0; k < 4; k++) {
      const u = Math.abs(way[k] / length);
      if (u * speed > limits[k][0]) speed = limits[k][0] / u;
      if (u * push > limits[k][1]) push = limits[k][1] / u;
    }
    const now = way.map((c) => (c / length) * speed);
    // The corner is as fast as the jerk of each axis allows.
    let v = i ? Math.min(speed, fast) : 0;
    if (v) {
      let factor = 1;
      for (let k = 0; k < 4; k++) {
        const jump = Math.abs((now[k] * v) / speed - (last[k] * v) / fast);
        if (jump > limits[k][2]) factor = Math.min(factor, limits[k][2] / jump);
      }
      v *= factor;
    }
    [long[i], top[i], pull[i], entry[i]] = [length, speed, push, v];
    [last, fast] = [now, speed];
  }
  for (let i = n - 1; i >= 0; i--) entry[i] = Math.min(entry[i], Math.sqrt(entry[i + 1] ** 2 + 2 * pull[i] * long[i]));
  let [total, v] = [0, 0];
  for (let i = 0; i < n; i++) {
    v = Math.min(v, entry[i]);
    const out = Math.min(entry[i + 1], Math.sqrt(v * v + 2 * pull[i] * long[i]));
    const peak = Math.min(top[i], Math.sqrt((2 * pull[i] * long[i] + v * v + out * out) / 2));
    const ramps = (2 * peak * peak - v * v - out * out) / (2 * pull[i]);
    total += (2 * peak - v - out) / pull[i] + Math.max(0, long[i] - ramps) / peak;
    v = out;
  }
  return total;
}

type Edge = [number, number, number, number];

/** The edges of a model at height z, with the material on their left. */
function section(stl: DataView, z: number): Edge[] {
  const out: Edge[] = [];
  const count = stl.getUint32(80, true);
  for (let i = 0; i < count; i++) {
    const at = 84 + 50 * i + 12;
    const p = [0, 1, 2].map((k) => [0, 4, 8].map((c) => stl.getFloat32(at + 12 * k + c, true)));
    const above = p.map((q) => q[2] > z);
    const up = Number(above[0]) + Number(above[1]) + Number(above[2]);
    if (up === 0 || up === 3) continue;
    const lone = above.indexOf(up === 1);
    const a = p[lone];
    const [b, c] = [p[(lone + 1) % 3], p[(lone + 2) % 3]].map((o) => {
      const t = (z - a[2]) / (o[2] - a[2]);
      return [a[0] + (o[0] - a[0]) * t, a[1] + (o[1] - a[1]) * t];
    });
    if (Math.hypot(b[0] - c[0], b[1] - c[1]) > 1e-6) out.push(up === 1 ? [c[0], c[1], b[0], b[1]] : [b[0], b[1], c[0], c[1]]);
  }
  return out;
}

function winding(edges: Edge[], x: number, y: number): number {
  let out = 0;
  for (const [a, b, c, d] of edges) {
    if (b <= y === d <= y) continue;
    const side = (c - a) * (y - b) - (x - a) * (d - b);
    if (b <= y) out += side > 0 ? 1 : 0;
    else out -= side < 0 ? 1 : 0;
  }
  return out;
}

/** Finds the line that is nearest to a point, with a grid of squares. */
class Near {
  cells = new Map<number, Edge[]>();
  constructor(edges: Edge[], readonly step = 2) {
    for (const e of edges) {
      const parts = Math.max(1, Math.ceil(Math.hypot(e[2] - e[0], e[3] - e[1]) / step));
      const seen = new Set<number>();
      for (let i = 0; i <= 2 * parts; i++) seen.add(this.key(this.cell(e[0] + ((e[2] - e[0]) * i) / (2 * parts)), this.cell(e[1] + ((e[3] - e[1]) * i) / (2 * parts))));
      for (const k of seen) this.cells.get(k)?.push(e) ?? this.cells.set(k, [e]);
    }
  }
  cell = (v: number) => Math.floor(v / this.step);
  key = (i: number, j: number) => (i + 5000) * 10000 + j + 5000;
  far(x: number, y: number): number {
    let best = Infinity;
    const [u, v] = [this.cell(x), this.cell(y)];
    // A line may only touch the corner of a square that it is not in, so one ring more is looked at.
    for (let r = 0; r < 200 && best > (r - 2) * this.step; r++) {
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j += Math.abs(i) === r ? 1 : 2 * r) {
          for (const [a, b, c, d] of this.cells.get(this.key(u + i, v + j)) ?? []) {
            const [p, q] = [c - a, d - b];
            const t = Math.min(1, Math.max(0, ((x - a) * p + (y - b) * q) / (p * p + q * q)));
            best = Math.min(best, Math.hypot(a + p * t - x, b + q * t - y));
          }
        }
      }
    }
    return best;
  }
}

/** How far the edge of the printed outer line is from the true outline in some layers, in mm, at points all along it. */
function misses(stl: DataView, moves: Moves, count = 10, points = 600): number[] {
  const by = new Map<number, Edge[]>();
  const { all, end } = moves;
  for (let m = 0; m < end; m += FIELDS) {
    if (all[m + E] <= 0 || all[m + PROP] || (all[m + X0] === all[m + X1] && all[m + Y0] === all[m + Y1])) continue;
    const z = Math.round(all[m + Z1] * 1000) / 1000;
    const line: Edge = [all[m + X0], all[m + Y0], all[m + X1], all[m + Y1]];
    by.get(z)?.push(line) ?? by.set(z, [line]);
  }
  const levels = [...by.keys()].filter((z) => z > 0.3).sort((a, b) => a - b);
  const step = Math.max(1, Math.floor(levels.length / count));
  const out: number[] = [];
  for (let n = 0, k = Math.floor(levels.length / (2 * count)); n < count && k < levels.length; n++, k += step) {
    const edges = section(stl, levels[k] - 0.1 + 1e-5);
    const near = new Near(by.get(levels[k])!);
    const sizes = edges.map(([a, b, c, d]) => Math.hypot(c - a, d - b));
    const whole = sizes.reduce((a, b) => a + b, 0);
    for (let i = 0, next = 0, sum = 0; i < edges.length; sum += sizes[i++]) {
      // The same way between any two points.
      for (; next < points && ((next + 0.5) * whole) / points < sum + sizes[i]; next++) {
        const [a, b, c, d] = edges[i];
        const t = (((next + 0.5) * whole) / points - sum) / sizes[i];
        const [x, y, u, v] = [a + (c - a) * t, b + (d - b) * t, ((d - b) / sizes[i]) * 0.01, (-(c - a) / sizes[i]) * 0.01];
        // Where parts overlap only the outside of all of them counts.
        if ((winding(edges, x + u, y + v) !== 0) !== (winding(edges, x - u, y - v) !== 0)) out.push(Math.abs(near.far(x, y) - 0.21));
      }
    }
  }
  return out.sort((a, b) => a - b);
}

function measure(model: string, path: string, support: boolean): Row {
  const moves = read(readFileSync(path, "latin1"));
  const { all, end } = moves;
  let [travel, long, pulls, plastic, under, back, way] = [0, 0, 0, 0, 0, 0, 0];
  const layers = new Set<number>();
  for (let m = 0; m < end; m += FIELDS) {
    const fed = all[m + E];
    const far = Math.hypot(all[m + X1] - all[m + X0], all[m + Y1] - all[m + Y0]);
    if (fed > 0) {
      // What only comes back is not used.
      const fresh = Math.max(0, fed - back);
      back = Math.max(0, back - fed);
      plastic += fresh;
      if (all[m + PROP]) under += fresh;
      if (far) {
        layers.add(all[m + Z1]);
        if (way > 1) travel += way;
        if (way > 5) long++;
        way = 0;
      }
    } else {
      way += far;
      if (fed < 0) {
        if (back === 0) pulls++;
        back -= fed;
      }
    }
  }
  const row: Row = { seconds: seconds(moves), filament: plastic / 1000, support: under / 1000, travel: travel / 1000, long, pulls, layers: layers.size };
  if (!support) {
    const raw = readFileSync(model);
    const off = misses(new DataView(raw.buffer, raw.byteOffset, raw.byteLength), moves);
    if (off.length) Object.assign(row, { off_mean: off.reduce((a, b) => a + b, 0) / off.length, off_95: off[Math.floor(off.length * 0.95)], off_share: off.filter((d) => d > 0.1).length / off.length });
  }
  return row;
}

async function measureAll(models: string, out: string, support: boolean, jobs: number, only?: string) {
  const done = load(out);
  const todo = Object.entries(done).flatMap(([model, row]) => Object.keys(row).filter((n) => !row[n].error && (!only || n === only) && size(join(out, n, `${model}.gcode`))).map((n) => [model, n]));
  const work = async () => {
    for (let job = todo.pop(); job; job = todo.pop()) {
      const [model, name] = job;
      const child = Bun.spawn([process.execPath, import.meta.path, "one", join(models, `${model}.stl`), join(out, name, `${model}.gcode`), ...(support ? ["--support"] : [])], { stdout: "pipe", stderr: "inherit" });
      const says = await new Response(child.stdout).text();
      if ((await child.exited) === 0) Object.assign(done[model][name], JSON.parse(says));
      else console.error("not measured:", name, model);
    }
  };
  await Promise.all(Array.from({ length: jobs }, work));
  save(out, done);
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};

function table(out: string, names: boolean) {
  const done = load(out);
  const models = Object.keys(done);
  const engines = [...new Set(models.flatMap((m) => Object.keys(done[m])))];
  const ok = (m: string, n: string) => done[m][n]?.seconds !== undefined;
  for (const n of engines) {
    const bad = models.filter((m) => !ok(m, n));
    console.log(`${n}: ${bad.length} of ${models.length} failed`);
    if (names) for (const m of bad) console.log("  ", m, "|", done[m][n]?.error?.replace(/\s+/g, " ").slice(-160));
  }
  const good = models.filter((m) => engines.every((n) => ok(m, n)));
  console.log(`\n${good.length} models that all of them sliced: the sum, and the median of the ratio to ${engines[0]}\n`);
  if (!good.length) return;
  const line = (title: string, cells: string[]) => console.log(title.padEnd(24) + cells.map((c) => c.padStart(17)).join(""));
  line("", engines);
  const sums: [string, string, number][] = [["wall", "slicing, s", 1], ["cpu", "CPU, s", 1], ["seconds", "print, h", 3600], ["filament", "filament, m", 1], ["support", "supports, m", 1], ["travel", "travel, m", 1], ["long", "ways over 5 mm", 1], ["pulls", "pull-backs", 1], ["bytes", "G-code, MB", 1e6]];
  for (const [key, title, scale] of sums) {
    line(title, engines.map((n) => {
      const ratio = good.filter((m) => done[m][engines[0]][key]).map((m) => done[m][n][key] / done[m][engines[0]][key]);
      return ratio.length ? `${Number((good.reduce((a, m) => a + done[m][n][key], 0) / scale).toPrecision(4))} (${median(ratio).toFixed(2)})` : "-";
    }));
  }
  const middles: [string, string, number][] = [["memory", "memory, MB, median", 1e-6], ["off_mean", "off outline, mean um", 1e3], ["off_95", "off outline, 95 % um", 1e3], ["off_share", "off by over 0.1 mm, %", 100]];
  for (const [key, title, scale] of middles) {
    if (good.every((m) => engines.every((n) => done[m][n][key] !== undefined))) line(title, engines.map((n) => (median(good.map((m) => done[m][n][key])) * scale).toFixed(2)));
  }
}

if (import.meta.main) {
  const { values: o, positionals: p } = parseArgs({
    args: Bun.argv.slice(2), allowPositionals: true,
    options: { engine: { type: "string", multiple: true, default: [] }, support: { type: "boolean", default: false }, names: { type: "boolean", default: false }, runs: { type: "string", default: "1" }, timeout: { type: "string", default: "120" }, jobs: { type: "string", default: String(Math.max(1, Math.floor(availableParallelism() * 0.75))) }, only: { type: "string" } },
  });
  const [what, a, b] = [p[0], p[1] && resolve(p[1]), p[2] && resolve(p[2])];
  if (what === "slice" && a && b && o.engine.length) {
    const engines = o.engine.map((e): [string, string[]] => [e.slice(0, e.indexOf("=")), e.slice(e.indexOf("=") + 1).split(" ").filter(Boolean)]);
    await sliceAll(a, b, engines, o.support, Number(o.runs), Number(o.timeout), o.only);
  } else if (what === "measure" && a && b) await measureAll(a, b, o.support, Number(o.jobs), o.only);
  else if (what === "one" && a && b) console.log(JSON.stringify(measure(a, b, o.support)));
  else if (what === "table" && a) table(a, o.names);
  else {
    console.error(ABOUT);
    process.exit(2);
  }
}
