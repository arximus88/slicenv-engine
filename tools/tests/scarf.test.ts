// SPDX-License-Identifier: AGPL-3.0-or-later
// The scarf seam: a wall starts low, gets up to its height on the way and goes over that part again at the end.
import { check, max, min, range, stl, sum, type Point } from "../gcode";
import { box, gcode, prism, report, test, type Settings } from "./scene";

const PLAIN: Settings = { elefant_foot_compensation: "0", seam_gap: "0", slow_down_for_layer_cooling: "0", enable_arc_fitting: "0", wall_loops: "2" };
const SCARF: Settings = { ...PLAIN, seam_slope_type: "external", seam_slope_start_height: "10%", seam_slope_min_length: "10", seam_slope_steps: "10" };
const ring = (r: number): Point[] => range(120).map(i => [120 + r * Math.cos((i * Math.PI) / 60), 120 + r * Math.sin((i * Math.PI) / 60)]);
const post = stl(prism(ring(12), 2));

/// The pieces of a feature in one layer, with the height at both ends.
function pieces(text: string, layer: number, feature = "Outer wall") {
  const out: { from: number[]; to: number[]; e: number }[] = [];
  let [k, now, at] = [-1, "", [0, 0, 0]];
  for (const l of text.split("\n")) {
    if (l === "; CHANGE_LAYER") k++;
    else if (l.startsWith("; FEATURE: ")) now = l.slice(11);
    else if (l.startsWith("G1 ")) {
      const get = (c: string, other: number) => Number(l.match(new RegExp(` ${c}(-?[\\d.]+)`))?.[1] ?? other);
      const to = [get("X", at[0]!), get("Y", at[1]!), get("Z", at[2]!)];
      if (k === layer && now === feature && get("E", 0) > 0 && (to[0] !== at[0] || to[1] !== at[1])) out.push({ from: at, to, e: get("E", 0) });
      at = to;
    }
  }
  return out;
}
const slanted = (text: string, layer = 5, feature = "Outer wall") => pieces(text, layer, feature).filter(p => p.from[2] !== p.to[2]);
const plastic = (text: string) => sum(pieces(text, 5).map(p => p.e));

test("slice closes a wall with a scarf seam", () => {
  const [usual, text] = [gcode(post, PLAIN), gcode(post, SCARF)];
  const up = slanted(text);
  const long = sum(up.map(p => Math.hypot(p.to[0]! - p.from[0]!, p.to[1]! - p.from[1]!)));
  check(Math.abs(long - 10) < 0.1 && Math.abs(up[0]!.from[2]! - 1.02) < 0.002 && Math.abs(max(up.map(p => p.to[2]!)) - 1.2) < 0.002, long, up[0]);
  check(min(up.map(p => p.to[2]! - p.from[2]!)) > 0);
  check(Math.abs(plastic(text) / plastic(usual) - 1) < 0.002, plastic(text), plastic(usual));
  check(slanted(text, 0).length === 0 && slanted(usual).length === 0);
  check(!report(post, SCARF).ignored.some(name => /scarf|slope/.test(name)));
  // A slower wall there, and less plastic, if they are asked for.
  check(plastic(gcode(post, { ...SCARF, scarf_joint_flow_ratio: "0.9" })) < plastic(text));
  // Not faster than the plastic melts, and never so slow that the speed is 0.
  const speeds = (c: Settings) => [...gcode(post, { ...SCARF, ...c }).matchAll(/^G1 X\S+ Y\S+ Z\S+ E(\S+) F(\d+)/gm)].map(m => Number(m[2]));
  check(max(speeds({ filament_max_volumetric_speed: "5", scarf_joint_flow_ratio: "2" })) < 0.6 * max(speeds({ filament_max_volumetric_speed: "5" })));
  check(min(speeds({ scarf_joint_speed: "0.001" })) >= 60);
});

test("slice leaves the seam as it is where a scarf does not fit", () => {
  // At a sharp corner with the condition, and on a dot.
  const cube = stl(box(100, 100, 0, 120, 120, 2));
  check(slanted(gcode(cube, SCARF)).length > 0);
  check(slanted(gcode(cube, { ...SCARF, seam_slope_conditional: "1" })).length === 0);
  check(slanted(gcode(post, { ...SCARF, seam_slope_conditional: "1" })).length > 0);
  check(slanted(gcode(stl(prism(ring(0.8), 2)), SCARF)).length === 0);
  // Holes and inner walls have their own settings.
  const tube = stl([...prism(ring(12), 2), ...prism(ring(7).toReversed(), 2)]);
  const near = (text: string) => slanted(text).some(p => Math.hypot(p.to[0]! - 120, p.to[1]! - 120) < 9);
  check(!near(gcode(tube, SCARF)) && near(gcode(tube, { ...SCARF, seam_slope_type: "all" })));
  check(slanted(gcode(tube, SCARF), 5, "Inner wall").length === 0 && slanted(gcode(tube, { ...SCARF, seam_slope_inner_walls: "1" }), 5, "Inner wall").length > 0);
});
