#!/usr/bin/env python3
# SPDX-License-Identifier: AGPL-3.0-or-later
"""Writes docs/SETTINGS.md: every setting of OrcaSlicer and Bambu Studio, and what both engines here do with it.

    tools/settings.py                       writes the table again
    tools/settings.py --check               only says whether it is as it should be
    tools/settings.py --names ORCA BAMBU    takes the names from src/libslic3r/PrintConfig.cpp of new versions, which
                                            also have to go into VERSIONS; only the names of settings are taken

What the engines read comes from src/ and blood/, the rest from the rules here. The names are in tools/settings.txt."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TABLE = ROOT / "docs" / "SETTINGS.md"
LIST = ROOT / "tools" / "settings.txt"
VERSIONS = "2.5.5", "2.9.2.65"

# What Bambu Studio calls a setting that OrcaSlicer has under another name.
SAME = {
    "sparse_infill_anchor": "infill_anchor", "sparse_infill_anchor_max": "infill_anchor_max", "chamber_temperatures": "chamber_temperature", "thumbnail_size": "thumbnails",
    "top_one_wall_type": "only_one_wall_top", "initial_layer_flow_ratio": "bottom_solid_infill_flow_ratio", "ironing_direction": "ironing_angle", "prime_tower_rib_wall": "wipe_tower_wall_type",
    "prime_tower_extra_rib_length": "wipe_tower_extra_rib_length", "prime_tower_rib_width": "wipe_tower_rib_width", "prime_tower_fillet_wall": "wipe_tower_fillet_wall",
    "extruder_clearance_max_radius": "extruder_clearance_radius", "machine_switch_extruder_time": "machine_tool_change_time", "sparse_infill_filament": "sparse_infill_filament_id",
    "solid_infill_filament": "internal_solid_filament_id", "wall_filament": "outer_wall_filament_id", "role_base_wipe_speed": "role_based_wipe_speed",
    "no_slow_down_for_cooling_on_outwalls": "dont_slow_down_outer_wall", "enable_support_ironing": "support_ironing", "sparse_infill_lattice_angle_1": "lateral_lattice_angle_1",
    "sparse_infill_lattice_angle_2": "lateral_lattice_angle_2",
}

# Settings that are followed only in part, and what is missing.
PART = {
    "brim_type": "немає намальованого brim, у Blood ще й вушок", "support_type": "немає підтримок лише за малюнком", "gcode_flavor": "Marlin і Klipper",
    "wall_sequence": "немає inner/outer/inner; тоді відмова", "timelapse_type": "немає плавного", "nozzle_diameter": "одне сопло",
    "sparse_infill_pattern": "лінії, сітка, gyroid, crosshatch, triangles, tri-hexagon, cubic, concentric, honeycomb, lightning", "top_surface_pattern": "monotonic і monotonicline", "bottom_surface_pattern": "monotonic і monotonicline",
    "internal_solid_infill_pattern": "monotonic", "support_style": "лише своє дерево", "support_base_pattern": "лише прямі лінії", "support_interface_pattern": "лише прямі лінії",
    "seam_position": "немає aligned_back; береться aligned", "bridge_angle": "лише для зовнішніх мостів", "ironing_type": "top і topmost, немає solid",
}
# What the engines do in a way of their own, whatever the setting says. That is no loss, so it is not in `ignored`.
OWN = {"independent_support_layer_height": "шари підтримок завжди ті самі, що й у деталі"}
REFUSED = {"spiral_mode": "ваза", "raft_layers": "пліт", "z_offset": "зсув по висоті"}
# Part of a feature that is not there; the setting that turns it on is named in `ignored`, or refused.
WITHIN = [
    (r"ironing_|support_ironing_|filament_ironing_", "прасування"), (r"fuzzy_skin_", "ворсиста поверхня"), (r"scarf_|seam_slope_|has_scarf|filament_scarf|override_filament_scarf|apply_scarf", "косий шов"), (r"raft_", "пліт"), (r"spiral_", "ваза"),
    (r"wall_(transition|distribution|maximum)|min_bead_width|min_feature_size|initial_layer_min_bead|min_length_factor", "стінки змінної ширини (Arachne)"),
    (r"hole_to_polyhole_", "багатокутні отвори"), (r"interlocking_", "зчеплення матеріалів"), (r"zaa_", "висота за формою верху"),
    (r"adaptive_pressure_advance_", "адаптивний pressure advance"), (r"make_overhang_printable_", "звиси без підтримок"), (r"overhang_reverse_", "зворотні звиси"),
    (r"input_shaping_|.*resonance_avoidance_speed", "гасіння вібрацій"), (r"brim_ears", "вушка brim"), (r"small_area_infill_flow_compensation_model", "подача на малих ділянках"),
    (r"max_volumetric_extrusion_rate_slope_|extrusion_rate_smoothing_", "згладжування подачі"), (r"infill_combination_max", "спільне заповнення шарів"),
    (r"skin_infill|skeleton_infill|infill_lock|infill_shift|symmetric_infill|lateral_lattice|lightning_|infill_overhang_angle|adaptive_infill|gyroid_optimized|sparse_infill_smooth|conformal_|locked_sk|infill_rotate_step|sub_top_surface_pattern", "інші візерунки заповнення"),
    (r"first_layer_flow_ratio|(outer_wall|inner_wall|overhang|sparse_infill|internal_solid_infill|gap_fill)_flow_ratio", "окремі подачі (set_other_flow_ratios)"),
    (r"extruder_clearance_|printing_by_object|print_order", "друк по одному предмету"), (r"max_travel_detour", "обхід стінок"), (r"small_perimeter_speed", "малі стінки"),
    (r"top_surface_expansion_", "розширення верху"), (r"max_bridge_length", "мости без підтримок"), (r"slowdown_(start|end)_", "сповільнення за висотою"), (r"periodic_modifier_", "періодичний модифікатор"),
    (r"(counter|hole)_(coef|limit)|circle_compensation_|diameter_limit", "корекція кіл"), (r"single_loop_draft_shield", "захист від протягів"), (r"support_bottom_interface_spacing", "нижній роздільний шар"), (r"fan_speedup_overhangs", "розгін вентилятора наперед"), (r"wipe_inward_distance", "витирання всередину"),
]
MANY = (r"ams_|default_ams|multi_nozzle|(printer|process)_nozzle_diameter_mode|cross_part_color|handle_hotend|min_temperature_when_ec|deretract_speed_extruder|filament_(idle|metal|pre_heating|velocity|diameter_map|extruder|max_temperature|multi_colour)|extruder$|prime_|enable_prime|wipe_tower|wiping|flush|filament_(ramming|multitool|cooling|loading|unloading|stamping|tower|toolchange|map|volume_map|nozzle_map|change|prime|mixed|"
        r"minimal_purge|pre_cooling|preheat|self|is_|soluble|printable|retract_length_nc|extruder_variant|flush|adhes)|toolchange|tool_change|change_filament|mmu_|.*_filament_id$|"
        r"support_(interface_)?filament|support_interface_not_for_body|support_object_skip_flush|purge_in|single_extruder|ooze|standby|preheat|cooling_tube|parking|extra_loading|high_current|"
        r"manual_filament|machine_(load|unload|tool|hotend)|extruder_|master_extruder|physical_extruder|print_extruder|printer_extruder|grab_length|enable_(tower|filament|mixed|pre_heat|belt_purge)|"
        r"group_algo|has_filament|hotend_|nozzle_flush|retract_(length|restart_extra)_toolchange|default_nozzle_volume|nozzle_volume|long_retractions|retraction_distances|enable_long_retraction|"
        r"filament_(long_retractions|retraction_distances)|wait_for_temp_on_wipe|support_fast_purge|(first|other)_layers?_sequence|.*_color_penetration|unloading|idle_temperature|start_end_points|required_nozzle")
OTHER = r"imex_|is_imex|pellet|spaghetti|effect_plate|belt_|gcode_remap|build_plate_tilt|parallel_printheads|support_parallel|bed_mesh|adaptive_bed_mesh|machine_max_junction|default_junction|pellet|enable_power_loss|enable_wrapping|wrapping_|scan_first|machine_max_force|machine_bed_mass|machine_max_printed"
SERVICE = (r"print_?host|printer_agent|host_type|bbl_use|preset_name|plugins|inherits|flashforge|default_bed|compatible_|process_notes|silent_mode|filament_colour_type|.*(notes|_colour|_settings_id|_plugin.*|_custom_(model|texture)|compatible_.*|inherits_group|_ids|thumbnails|_cost|calib.*)$|filename_format|printer_(model|variant|technology|structure)|"
           r"filament_(dev|cost|ids)|gcode_(add|comments|label|skip)|high_precision|exclude_object|use_3mf|upward|different_settings|default_(print|filament)|support_multi_bed|best_object|preferred_or|"
           r"bbl_|nozzle_(type|hrc|height)|template_custom|machine_pause|bed_temperature_formula|slicing_pipeline|nozzle_temperature_range_low|(min|max)_layer_height|print_compatible|cooling_filter|"
           r"support_cooling_filter|thumbnails_format|fan_direction|volumetric_speed_coeff|use_relative|other_layers_print|first_layer_print_seq|time_cost|activate_chamber|support_chamber|chamber_minimal|bed_exclude_vol")
GROUPS = [
    ("Підтримки", r".*support|tree_|enforce_|raft_|max_bridge_length|independent_support"),
    ("Обдув і охолодження", r".*fan(_|$)|slow_down|dont_slow|.*air_filtration|cooling_"),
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
    ("Принтер, G-code та інше", r".*"),
]
MARKS = {
    "yes": ("✅", "працює"), "part": ("◐", "працює частково"), "told": ("🔔", "не працює, рушій про це каже"), "own": ("≈", "рушій робить по-своєму"), "mute": ("🔇", "не працює, а рушій мовчить"),
    "within": ("↳", "належить до функції, якої немає"), "refused": ("⛔", "рушій відмовляється різати"), "none": ("—", "немає; у профілях Orca такого параметра теж немає"),
}


def rattle():
    """What the sources read, what they name in `ignored` with the values that are fine, and what they refuse."""
    text = (ROOT / "src" / "printer.rt").read_text("utf-8")
    at, end = text.index("const UNKNOWN:"), text.index("/// Where the outer walls start")
    told = dict(re.findall(r'\("(\w+)", "([^"]*)"\)', text[at:end]))
    loops = " ".join(re.findall(r"for \(name, plain\) in \[(.*?)\] \{", text, re.S))
    told.update((n, v) for n, v in re.findall(r'\("(\w+)", "([^"]*)"\)', loops) if n not in REFUSED)
    return with_lists(set(re.findall(r'"(\w+)"', text[:at] + text[end:])), re.findall(r'axes\("(\w+)"', text)), told, {n for n in REFUSED if f'("{n}", "0")' in text}


def blood():
    text = (ROOT / "blood" / "printer.blood").read_text("utf-8")
    # Every function that gives such pairs lists what is not followed.
    lists = re.findall(r"fn \w+\(\) -> Vec<\(str, str\)> \{.*?\n\}\n", text, re.S)
    told = dict(re.findall(r'\("(\w+)", "([^"]*)"\)', "".join(lists)))
    for part in lists:
        text = text.replace(part, "")
    refused = set(REFUSED) | set(re.findall(r'"(\w+) = 1 is not supported yet"', text))
    return with_lists(set(re.findall(r'"(\w+)"', text)), re.findall(r'axes_of\(c, "(\w+)"', text)), told, refused


def with_lists(read, axes):
    return read | {f"{n}_{a}" for n in axes for a in "xyze"} | {f"{n}_initial_layer" for n in read if n.endswith("_plate_temp")}


def state(n, engine, within, in_orca):
    read, told, refused = engine
    if n in refused:
        return "refused"
    if n in PART and (n in read or n in told):
        # Of a thing that is only named there is nothing.
        return "told" if told.get(n) in ("0", "no_brim", "no ironing") else "part"
    if n in told:
        return "told"
    if n in read:
        return "yes"
    if n in OWN:
        return "own"
    if "enable_support" in refused and re.match(r"support_|tree_|bridge_no_support|enforce_support", n) or within:
        return "within"
    return "mute" if in_orca else "none"


def values(text):
    return f"`{text.replace('|', '`, `')}`" if text else "порожнє"


def rows(names):
    engines = rattle(), blood()
    out = []
    for n, (orca, bambu) in sorted(names.items()):
        within = next((what for rule, what in WITHIN if re.match(rule, n)), None)
        states = [state(n, e, within, orca) for e in engines]
        known = [s in ("yes", "part", "told", "refused") for s in states]
        kind = "print"
        if not any(known) and not within:
            kind = next((k for k, rule in (("other", OTHER), ("many", MANY), ("service", SERVICE)) if re.match(rule, n)), "print")
        notes = []
        if n in REFUSED or n in PART:
            notes.append(REFUSED.get(n) or PART[n])
        elif "own" in states:
            notes.append(OWN[n])
        elif "told" in states:
            notes.append("є лише " + values(engines[0][1].get(n, engines[1][1].get(n))))
        elif "within" in states:
            notes.append(within or "підтримки")
        if n in PART and "part" == states[1] and engines[1][1].get(n) != engines[0][1].get(n):
            notes.append("Blood: " + values(engines[1][1].get(n, "")))
        if isinstance(bambu, str):
            notes.append(f"у Bambu `{bambu}`")
        group = next(g for g, rule in GROUPS if re.match(rule, n))
        out.append((n, group, kind, orca, bool(bambu), states, "; ".join(notes)))
    return out


def page(all_rows):
    core = [r for r in all_rows if r[2] == "print"]
    orca = [r for r in core if r[3]]
    text = ["# Усі параметри", "",
            f"Усі параметри OrcaSlicer {VERSIONS[0]} і Bambu Studio {VERSIONS[1]} та що з ними роблять обидва рушії з цього репозиторію. Для Orca й Bambu Studio ✅ означає, що такий параметр там є. "
            "Стан рушіїв `tools/settings.py` бере з їхнього коду, а тест перевіряє, чи таблиця не застаріла. План — у [PLAN.md](PLAN.md).", "",
            "Рушії читають параметри під назвами Orca. Якщо Bambu Studio називає те саме інакше, це сказано в примітці.", "",
            "## Підсумок: друк одним матеріалом", "",
            f"| | Orca {VERSIONS[0]} | Bambu Studio {VERSIONS[1]} | Rattle | Blood |", "|---|---:|---:|---:|---:|",
            f"| **Параметрів є** | **{len(orca)}** | **{sum(r[4] for r in core)}** | | |"]
    for s in MARKS:
        text.append(f"| {MARKS[s][0]} {MARKS[s][1]} | | | {sum(r[5][0] == s for r in core)} | {sum(r[5][1] == s for r in core)} |")
    rest = lambda k, i: sum(r[2] == k and r[i] for r in all_rows)
    text += ["", "Окремо, бо рушії цього ще не вміють або воно не стосується нарізки:", "", f"| | Orca {VERSIONS[0]} | Bambu Studio {VERSIONS[1]} |", "|---|---:|---:|"]
    lists = (("many", "Кілька матеріалів, сопел чи вежа очищення"), ("other", "Особливі принтери та їхні функції"), ("service", "Службові: назви, нотатки, кольори, мережа"))
    text += [f"| {title} | {rest(k, 3)} | {rest(k, 4)} |" for k, title in lists]
    text += ["", "Будь-який параметр можна також вставити в G-code початку, кінця чи зміни шару як `[назва]`.", ""]
    for g, _ in GROUPS:
        own = [r for r in core if r[1] == g]
        if own:
            text += [f"## {g}", "", "| Параметр | Orca | Bambu | Rattle | Blood | Примітка |", "|---|:-:|:-:|:-:|:-:|---|"]
            text += [f"| `{n}` | {'✅' if o else '—'} | {'✅' if b else '—'} | {MARKS[s[0]][0]} | {MARKS[s[1]][0]} | {note} |" for n, _, _, o, b, s, note in own] + [""]
    for k, title in lists:
        text += [f"## {title}", ""]
        for who, keep in (("Orca й Bambu Studio", (True, True)), ("Лише Orca", (True, False)), ("Лише Bambu Studio", (False, True))):
            some = [f"`{r[0]}`" for r in all_rows if r[2] == k and (r[3], r[4]) == keep]
            if some:
                text += [f"**{who}:** " + ", ".join(some), ""]
    return "\n".join(text)


def names_of(path):
    """The names of the settings for printers with filament."""
    text = Path(path).read_text("utf-8")
    out = {f"machine_max_{k}_{a}" for k in ("speed", "acceleration", "jerk") for a in "xyze"}
    for part in re.split(r"(?m)^(?=void PrintConfigDef::|[A-Za-z]\w*ConfigDef::\w*ConfigDef\()", text):
        if part.startswith("void PrintConfigDef::") and "sla" not in part[:80]:
            out |= {n for n in re.findall(r'\badd(?:_nullable)?\(\s*"(\w+)"', part) if not n.endswith("_")}
    return out


def main():
    if "--names" in sys.argv:
        orca, bambu = (names_of(p) for p in sys.argv[2:4])
        lines = []
        for n in sorted(orca | {SAME.get(b, b) for b in bambu}):
            other = next((b for b in sorted(bambu) if SAME.get(b) == n), "")
            lines.append(" ".join([n] + ["orca"] * (n in orca) + ["bambu"] * (n in bambu) + [f"bambu={other}"] * (n not in bambu and other != "")))
        LIST.write_text("\n".join(lines) + "\n", "utf-8", newline="\n")
    names = {}
    for line in LIST.read_text("utf-8").splitlines():
        n, *who = line.split()
        names[n] = ("orca" in who, next((w[6:] for w in who if w.startswith("bambu=")), "bambu" in who))
    new = page(rows(names))
    if "--check" in sys.argv:
        return 0 if new == TABLE.read_text("utf-8") else 1
    TABLE.write_text(new, "utf-8", newline="\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
