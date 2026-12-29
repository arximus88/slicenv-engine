#!/usr/bin/env python3
# SPDX-License-Identifier: Apache-2.0
"""Writes docs/SETTINGS.md: what the engine does with every setting that OrcaSlicer puts into its G-code.

    tools/settings.py ORCA.gcode    takes the names from a file of OrcaSlicer
    tools/settings.py               keeps the names that the table has
    tools/settings.py --check       only says whether the table is as it should be

What the engine reads comes from src/, the rest from the rules here."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLE = ROOT / "docs" / "SETTINGS.md"

# Settings that are followed only in part, and what is missing.
PART = {
    "brim_type": "немає вушок і намальованого brim", "support_type": "немає підтримок лише за малюнком", "gcode_flavor": "Marlin і Klipper",
    "wall_sequence": "немає inner/outer/inner; тоді відмова", "timelapse_type": "немає плавного", "nozzle_diameter": "одне сопло",
    "sparse_infill_pattern": "лінії, сітка, gyroid", "top_surface_pattern": "monotonic і monotonicline", "bottom_surface_pattern": "monotonic і monotonicline",
    "internal_solid_infill_pattern": "monotonic", "support_style": "лише своє дерево", "support_base_pattern": "лише прямі лінії", "support_interface_pattern": "лише прямі лінії",
    "seam_position": "немає aligned_back; береться aligned", "bridge_angle": "лише для зовнішніх мостів", "bridge_flow": "також для внутрішніх",
}
REFUSED = {"spiral_mode": "ваза", "raft_layers": "пліт", "z_offset": "зсув по висоті"}
# Part of a feature that is not there; the setting that turns it on is named in `ignored`, or refused.
WITHIN = [
    (r"ironing_|support_ironing_", "прасування"), (r"fuzzy_skin_", "ворсиста поверхня"), (r"scarf_|seam_slope_|has_scarf", "косий шов"), (r"raft_", "пліт"), (r"spiral_", "ваза"),
    (r"wall_(transition|distribution|maximum)|min_bead_width|min_feature_size|initial_layer_min_bead|min_length_factor", "стінки змінної ширини (Arachne)"),
    (r"hole_to_polyhole_", "багатокутні отвори"), (r"interlocking_", "зчеплення матеріалів"), (r"zaa_", "висота за формою верху"),
    (r"adaptive_pressure_advance_", "адаптивний pressure advance"), (r"make_overhang_printable_", "звиси без підтримок"), (r"overhang_reverse_", "зворотні звиси"),
    (r"input_shaping_|.*resonance_avoidance_speed", "гасіння вібрацій"), (r"brim_ears_", "вушка brim"), (r"small_area_infill_flow_compensation_model", "подача на малих ділянках"),
    (r"max_volumetric_extrusion_rate_slope_|extrusion_rate_smoothing_", "згладжування подачі"), (r"infill_combination_max", "спільне заповнення шарів"),
    (r"skin_infill|skeleton_infill|infill_lock|infill_shift|symmetric_infill|lateral_lattice|lightning_|infill_overhang_angle|adaptive_infill|gyroid_optimized|sparse_infill_smooth", "інші візерунки заповнення"),
    (r"first_layer_flow_ratio|(outer_wall|inner_wall|overhang|sparse_infill|internal_solid_infill|gap_fill)_flow_ratio", "окремі подачі (set_other_flow_ratios)"),
    (r"extruder_clearance_|printing_by_object|print_order", "друк по одному предмету"), (r"max_travel_detour", "обхід стінок"), (r"small_perimeter_speed", "малі стінки"),
    (r"top_surface_expansion_", "розширення верху"), (r"max_bridge_length", "мости без підтримок"), (r"single_loop_draft_shield", "захист від протягів"),
]
MANY = (r"wait_for_temp|prime_|enable_prime|wipe_tower|wiping|flush|filament_(ramming|multitool|cooling|loading|unloading|stamping|tower|toolchange|map|volume_map|nozzle_map|change|prime|mixed|"
        r"minimal_purge|pre_cooling|preheat|self|is_|soluble|printable|retract_length_nc|extruder_variant|flush|adhes)|toolchange|tool_change|change_filament|mmu_|.*_filament_id$|"
        r"support_(interface_)?filament|support_interface_not_for_body|support_object_skip_flush|purge_in|single_extruder|ooze|standby|preheat|cooling_tube|parking|extra_loading|high_current|"
        r"manual_filament|machine_(load|unload|tool|hotend)|extruder_|master_extruder|physical_extruder|print_extruder|printer_extruder|grab_length|enable_(tower|filament|mixed|pre_heat|belt_purge)|"
        r"group_algo|has_filament|hotend_|nozzle_flush|retract_(length|restart_extra)_toolchange|default_nozzle_volume|nozzle_volume|long_retractions|retraction_distances|enable_long_retraction|"
        r"filament_(long_retractions|retraction_distances)|.*_color_penetration|unloading|idle_temperature|start_end_points|required_nozzle")
OTHER = r"belt_|gcode_remap|build_plate_tilt|parallel_printheads|support_parallel|bed_mesh|adaptive_bed_mesh|machine_max_junction|default_junction|pellet|enable_power_loss|enable_wrapping|wrapping_|scan_first|machine_max_force|machine_bed_mass|machine_max_printed"
SERVICE = (r".*(notes|_colour|_settings_id|_plugin.*|_custom_(model|texture)|compatible_.*|inherits_group|_ids|thumbnails|_cost|calib.*)$|filename_format|printer_(model|variant|technology|structure)|"
           r"filament_(dev|cost|ids)|gcode_(add|comments|label|skip)|high_precision|exclude_object|use_3mf|upward|different_settings|default_(print|filament)|support_multi_bed|best_object|preferred_or|"
           r"bbl_|nozzle_(type|hrc|height)|template_custom|machine_pause|bed_temperature_formula|slicing_pipeline|nozzle_temperature_range_low|(min|max)_layer_height|print_compatible|cooling_filter|"
           r"support_cooling_filter|volumetric_speed_coeff|use_relative|other_layers_print|first_layer_print_seq|time_cost|activate_chamber|support_chamber|chamber_minimal|bed_exclude_vol")
GROUPS = [
    ("Підтримки", r".*support|tree_|enforce_|raft_|max_bridge_length|independent_support"),
    ("Обдув і охолодження", r".*fan|slow_down|dont_slow|.*air_filtration|cooling_"),
    ("Температури", r".*temp(erature)?(_|$)|.*chamber"),
    ("Мости й звиси", r".*bridge|.*overhang|detect_overhang|counterbore|unsupported_wall"),
    ("Шов", r"seam_|.*scarf|staggered|wipe_(on|before|inward)"),
    ("Втягування й переїзди", r".*retract|wipe|z_hop|travel_|.*travel|reduce_crossing|role_based"),
    ("Прискорення й ривки", r".*(acceleration|jerk|accel_to)"),
    ("Швидкості", r".*speed"),
    ("Подача пластику", r".*flow|.*pressure_advance|.*volumetric|filament_(diameter|density|shrink)"),
    ("Верх, низ і заповнення", r".*(infill|solid|surface|shell|pattern|gap_fill|lattice|lightning|gyroid|lines?_direction|layer_direction|fill_multiline|density)"),
    ("Спідниця й brim", r".*(skirt|brim|draft_shield)"),
    ("Прасування й поверхня", r"ironing|fuzzy|zaa"),
    ("Стінки й точність", r".*(wall|perimeter|width|compensation|bead|hole|resolution|closing|slicing_mode|arc_fitting|feature_size|length_factor|precise|shape|layer_height|print_height|z_offset|spiral|interlock|interface_shells)"),
    ("Принтер і G-code", r".*"),
]
NAMES = {"yes": "✅ працює", "part": "◐ частково", "told": "🔔 не працює, рушій про це каже", "mute": "🔇 не працює й рушій мовчить", "within": "↳ частина функції, якої немає", "refused": "⛔ рушій відмовляється різати"}


def found():
    """What the sources read, and what they name in `ignored` with the values that are fine."""
    text = (ROOT / "src" / "printer.rt").read_text("utf-8")
    at, end = text.index("const UNKNOWN:"), text.index("/// Where the outer walls start")
    told = dict(re.findall(r'\("(\w+)", "([^"]*)"\)', text[at:end]))
    loops = " ".join(re.findall(r"for \(name, plain\) in \[(.*?)\] \{", text, re.S))
    told.update((n, v) for n, v in re.findall(r'\("(\w+)", "([^"]*)"\)', loops) if n not in REFUSED)
    read = set(re.findall(r'"(\w+)"', text[:at] + text[end:]))
    axes = {f"{n}_{a}" for n in re.findall(r'axes\("(\w+)"', text) for a in "xyze"}
    beds = {f"{n}_initial_layer" for n in read if n.endswith("_plate_temp")}
    return read | axes | beds, told


def rows(names):
    read, told = found()
    out = []
    for n in sorted(names):
        within = next((what for rule, what in WITHIN if re.match(rule, n)), None)
        if n in REFUSED:
            state, note = "refused", REFUSED[n]
        elif n in PART:
            state, note = "part", PART[n]
        elif n in told:
            state, note = "told", f"є лише `{told[n].replace('|', '`, `')}`" if told[n] else "є лише порожнє"
        elif n in read:
            state, note = "yes", ""
        elif within:
            state, note = "within", within
        elif re.match(OTHER, n):
            state, note = "other", ""
        elif re.match(MANY, n):
            state, note = "many", ""
        elif re.match(SERVICE, n):
            state, note = "service", ""
        else:
            state, note = "mute", ""
        group = next(g for g, rule in GROUPS if re.match(rule, n))
        out.append((n, group, state, note))
    return out


def page(all_rows):
    count = lambda s: sum(r[2] == s for r in all_rows)
    core = [r for r in all_rows if r[2] in NAMES]
    text = ["# Усі параметри", "",
            "Що рушій робить з кожним параметром, який OrcaSlicer 2.5.0 записує у свій G-code. Таблицю пише `tools/settings.py` з коду рушія, а тест перевіряє, чи вона не застаріла. Рушій на Blood тут не враховано. План — у [PLAN.md](PLAN.md).", "",
            "| Стан | Параметрів |", "|---|---:|"]
    text += [f"| {NAMES[s]} | {count(s)} |" for s in NAMES]
    text += [f"| **Разом для друку одним матеріалом** | **{len(core)}** |", f"| Кілька матеріалів, сопел чи вежа очищення: ще немає | {count('many')} |",
             f"| Інші принтери та їхні функції | {count('other')} |", f"| Службові: назви, нотатки, кольори, вікна програми | {count('service')} |", f"| **Усього** | **{len(all_rows)}** |", "",
             "Будь-який параметр можна також вставити в G-code початку, кінця чи зміни шару як `[назва]`.", ""]
    for g, _ in GROUPS:
        own = [r for r in core if r[1] == g]
        if own:
            done = sum(r[2] in ("yes", "part") for r in own)
            text += [f"## {g} ({done} з {len(own)})", "", "| Параметр | Стан | Примітка |", "|---|---|---|"]
            text += [f"| `{n}` | {NAMES[s]} | {note} |" for n, _, s, note in own] + [""]
    for state, title in (("many", "Кілька матеріалів, сопел чи вежа очищення"), ("other", "Інші принтери та їхні функції"), ("service", "Службові")):
        text += [f"## {title}", "", ", ".join(f"`{r[0]}`" for r in all_rows if r[2] == state), ""]
    return "\n".join(text)


def main():
    given = [a for a in sys.argv[1:] if a != "--check"]
    if given:
        text = Path(given[0]).read_text("utf-8", errors="replace")
        block = text[text.index("; CONFIG_BLOCK_START"):text.index("; CONFIG_BLOCK_END")]
        names = set(re.findall(r"^; (\w+) =", block, re.M))
    else:
        text = TABLE.read_text("utf-8")
        names = set(re.findall(r"^\| `(\w+)`", text, re.M)) | {n for l in text.splitlines() if l.startswith("`") for n in re.findall(r"`(\w+)`", l)}
    new = page(rows(names))
    if "--check" in sys.argv:
        return 0 if new == TABLE.read_text("utf-8") else 1
    TABLE.write_text(new, "utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
