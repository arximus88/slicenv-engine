# Усі параметри

Що рушій робить з кожним параметром, який OrcaSlicer 2.5.0 записує у свій G-code. Таблицю пише `tools/settings.py` з коду рушія, а тест перевіряє, чи вона не застаріла. Рушій на Blood тут не враховано. План — у [PLAN.md](PLAN.md).

| Стан | Параметрів |
|---|---:|
| ✅ працює | 170 |
| ◐ частково | 16 |
| 🔔 не працює, рушій про це каже | 80 |
| 🔇 не працює й рушій мовчить | 75 |
| ↳ частина функції, якої немає | 121 |
| ⛔ рушій відмовляється різати | 3 |
| **Разом для друку одним матеріалом** | **465** |
| Кілька матеріалів, сопел чи вежа очищення: ще немає | 158 |
| Інші принтери та їхні функції | 32 |
| Службові: назви, нотатки, кольори, вікна програми | 70 |
| **Усього** | **725** |

Будь-який параметр можна також вставити в G-code початку, кінця чи зміни шару як `[назва]`.

## Підтримки (22 з 58)

| Параметр | Стан | Примітка |
|---|---|---|
| `bridge_no_support` | 🔔 не працює, рушій про це каже | є лише `0` |
| `enable_support` | ✅ працює |  |
| `enforce_support_layers` | 🔔 не працює, рушій про це каже | є лише `0` |
| `independent_support_layer_height` | 🔇 не працює й рушій мовчить |  |
| `max_bridge_length` | ↳ частина функції, якої немає | мости без підтримок |
| `raft_contact_distance` | ↳ частина функції, якої немає | пліт |
| `raft_expansion` | ↳ частина функції, якої немає | пліт |
| `raft_first_layer_density` | ↳ частина функції, якої немає | пліт |
| `raft_first_layer_expansion` | ↳ частина функції, якої немає | пліт |
| `raft_layers` | ⛔ рушій відмовляється різати | пліт |
| `small_support_perimeter_speed` | 🔇 не працює й рушій мовчить |  |
| `small_support_perimeter_threshold` | 🔇 не працює й рушій мовчить |  |
| `support_air_filtration` | ✅ працює |  |
| `support_angle` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_base_pattern` | ◐ частково | лише прямі лінії |
| `support_base_pattern_spacing` | ✅ працює |  |
| `support_bottom_interface_spacing` | 🔇 не працює й рушій мовчить |  |
| `support_bottom_z_distance` | ✅ працює |  |
| `support_critical_regions_only` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_expansion` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_flow_ratio` | 🔔 не працює, рушій про це каже | є лише `1` |
| `support_interface_bottom_layers` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_interface_flow_ratio` | 🔔 не працює, рушій про це каже | є лише `1` |
| `support_interface_loop_pattern` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_interface_pattern` | ◐ частково | лише прямі лінії |
| `support_interface_spacing` | ✅ працює |  |
| `support_interface_speed` | ✅ працює |  |
| `support_interface_top_layers` | ✅ працює |  |
| `support_ironing` | 🔔 не працює, рушій про це каже | є лише `0` |
| `support_ironing_flow` | ↳ частина функції, якої немає | прасування |
| `support_ironing_pattern` | ↳ частина функції, якої немає | прасування |
| `support_ironing_spacing` | ↳ частина функції, якої немає | прасування |
| `support_line_width` | ✅ працює |  |
| `support_material_interface_fan_speed` | 🔔 не працює, рушій про це каже | є лише `-1` |
| `support_object_first_layer_gap` | 🔇 не працює й рушій мовчить |  |
| `support_object_xy_distance` | ✅ працює |  |
| `support_on_build_plate_only` | ✅ працює |  |
| `support_remove_small_overhang` | 🔇 не працює й рушій мовчить |  |
| `support_speed` | ✅ працює |  |
| `support_style` | ◐ частково | лише своє дерево |
| `support_threshold_angle` | ✅ працює |  |
| `support_threshold_overlap` | 🔇 не працює й рушій мовчить |  |
| `support_top_z_distance` | ✅ працює |  |
| `support_type` | ◐ частково | немає підтримок лише за малюнком |
| `tree_support_angle_slow` | 🔇 не працює й рушій мовчить |  |
| `tree_support_auto_brim` | 🔇 не працює й рушій мовчить |  |
| `tree_support_branch_angle` | ✅ працює |  |
| `tree_support_branch_angle_organic` | 🔇 не працює й рушій мовчить |  |
| `tree_support_branch_diameter` | ✅ працює |  |
| `tree_support_branch_diameter_angle` | ✅ працює |  |
| `tree_support_branch_diameter_organic` | 🔇 не працює й рушій мовчить |  |
| `tree_support_branch_distance` | ✅ працює |  |
| `tree_support_branch_distance_organic` | 🔇 не працює й рушій мовчить |  |
| `tree_support_brim_width` | 🔇 не працює й рушій мовчить |  |
| `tree_support_tip_diameter` | ✅ працює |  |
| `tree_support_top_rate` | 🔇 не працює й рушій мовчить |  |
| `tree_support_wall_count` | 🔔 не працює, рушій про це каже | є лише `0`, `1` |
| `unsupported_wall_last` | 🔇 не працює й рушій мовчить |  |

## Обдув і охолодження (22 з 35)

| Параметр | Стан | Примітка |
|---|---|---|
| `activate_air_filtration` | ✅ працює |  |
| `activate_air_filtration_during_print` | ✅ працює |  |
| `activate_air_filtration_on_completion` | ✅ працює |  |
| `additional_cooling_fan_speed` | ✅ працює |  |
| `additional_fan_full_speed_layer` | 🔇 не працює й рушій мовчить |  |
| `auxiliary_fan` | ✅ працює |  |
| `close_additional_fan_first_x_layers` | ✅ працює |  |
| `close_fan_the_first_x_layers` | ✅ працює |  |
| `complete_print_exhaust_fan_speed` | ✅ працює |  |
| `dont_slow_down_outer_wall` | 🔔 не працює, рушій про це каже | є лише `0` |
| `during_print_exhaust_fan_speed` | ✅ працює |  |
| `elefant_foot_compensation` | ✅ працює |  |
| `elefant_foot_compensation_layers` | 🔔 не працює, рушій про це каже | є лише `1` |
| `elefant_foot_layers_density` | 🔇 не працює й рушій мовчить |  |
| `enable_overhang_bridge_fan` | ✅ працює |  |
| `fan_cooling_layer_time` | ✅ працює |  |
| `fan_direction` | 🔇 не працює й рушій мовчить |  |
| `fan_kickstart` | 🔔 не працює, рушій про це каже | є лише `0` |
| `fan_max_speed` | ✅ працює |  |
| `fan_min_speed` | ✅ працює |  |
| `fan_speedup_overhangs` | 🔇 не працює й рушій мовчить |  |
| `fan_speedup_time` | 🔔 не працює, рушій про це каже | є лише `0` |
| `first_x_layer_fan_speed` | ✅ працює |  |
| `full_fan_speed_layer` | ✅ працює |  |
| `initial_layer_fan_speed` | 🔔 не працює, рушій про це каже | є лише `-1` |
| `internal_bridge_fan_speed` | 🔔 не працює, рушій про це каже | є лише `-1` |
| `ironing_fan_speed` | ↳ частина функції, якої немає | прасування |
| `overhang_fan_speed` | ✅ працює |  |
| `overhang_fan_threshold` | ✅ працює |  |
| `part_cooling_fan_min_pwm` | 🔇 не працює й рушій мовчить |  |
| `reduce_fan_stop_start_freq` | ✅ працює |  |
| `slow_down_for_layer_cooling` | ✅ працює |  |
| `slow_down_layer_time` | ✅ працює |  |
| `slow_down_layers` | 🔔 не працює, рушій про це каже | є лише `0` |
| `slow_down_min_speed` | ✅ працює |  |

## Температури (20 з 20)

| Параметр | Стан | Примітка |
|---|---|---|
| `chamber_temperature` | ✅ працює |  |
| `cool_plate_temp` | ✅ працює |  |
| `cool_plate_temp_initial_layer` | ✅ працює |  |
| `eng_plate_temp` | ✅ працює |  |
| `eng_plate_temp_initial_layer` | ✅ працює |  |
| `filament_flush_temp` | ✅ працює |  |
| `first_layer_bed_temperature` | ✅ працює |  |
| `first_layer_temperature` | ✅ працює |  |
| `hot_plate_temp` | ✅ працює |  |
| `hot_plate_temp_initial_layer` | ✅ працює |  |
| `nozzle_temperature` | ✅ працює |  |
| `nozzle_temperature_initial_layer` | ✅ працює |  |
| `nozzle_temperature_range_high` | ✅ працює |  |
| `supertack_plate_temp` | ✅ працює |  |
| `supertack_plate_temp_initial_layer` | ✅ працює |  |
| `temperature_vitrification` | ✅ працює |  |
| `textured_cool_plate_temp` | ✅ працює |  |
| `textured_cool_plate_temp_initial_layer` | ✅ працює |  |
| `textured_plate_temp` | ✅ працює |  |
| `textured_plate_temp_initial_layer` | ✅ працює |  |

## Мости й звиси (9 з 35)

| Параметр | Стан | Примітка |
|---|---|---|
| `adaptive_pressure_advance_bridges` | ↳ частина функції, якої немає | адаптивний pressure advance |
| `adaptive_pressure_advance_overhangs` | ↳ частина функції, якої немає | адаптивний pressure advance |
| `bridge_acceleration` | ✅ працює |  |
| `bridge_angle` | ◐ частково | лише для зовнішніх мостів |
| `bridge_density` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `bridge_flow` | ◐ частково | також для внутрішніх |
| `bridge_line_width` | 🔇 не працює й рушій мовчить |  |
| `bridge_speed` | ✅ працює |  |
| `counterbore_hole_bridging` | 🔔 не працює, рушій про це каже | є лише `none` |
| `detect_overhang_wall` | 🔇 не працює й рушій мовчить |  |
| `dont_filter_internal_bridges` | 🔇 не працює й рушій мовчить |  |
| `enable_extra_bridge_layer` | 🔔 не працює, рушій про це каже | є лише `disabled` |
| `enable_overhang_speed` | ✅ працює |  |
| `extra_perimeters_on_overhangs` | 🔔 не працює, рушій про це каже | є лише `0` |
| `infill_overhang_angle` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `internal_bridge_angle` | 🔇 не працює й рушій мовчить |  |
| `internal_bridge_density` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `internal_bridge_flow` | 🔇 не працює й рушій мовчить |  |
| `internal_bridge_speed` | 🔇 не працює й рушій мовчить |  |
| `lightning_overhang_angle` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `make_overhang_printable` | 🔔 не працює, рушій про це каже | є лише `0` |
| `make_overhang_printable_angle` | ↳ частина функції, якої немає | звиси без підтримок |
| `make_overhang_printable_hole_size` | ↳ частина функції, якої немає | звиси без підтримок |
| `overhang_1_4_speed` | ✅ працює |  |
| `overhang_2_4_speed` | ✅ працює |  |
| `overhang_3_4_speed` | ✅ працює |  |
| `overhang_4_4_speed` | ✅ працює |  |
| `overhang_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `overhang_reverse` | 🔔 не працює, рушій про це каже | є лише `0` |
| `overhang_reverse_internal_only` | ↳ частина функції, якої немає | зворотні звиси |
| `overhang_reverse_threshold` | ↳ частина функції, якої немає | зворотні звиси |
| `relative_bridge_angle` | 🔇 не працює й рушій мовчить |  |
| `scarf_overhang_threshold` | ↳ частина функції, якої немає | косий шов |
| `thick_bridges` | 🔔 не працює, рушій про це каже | є лише `0` |
| `thick_internal_bridges` | 🔇 не працює й рушій мовчить |  |

## Шов (2 з 18)

| Параметр | Стан | Примітка |
|---|---|---|
| `has_scarf_joint_seam` | ↳ частина функції, якої немає | косий шов |
| `scarf_angle_threshold` | ↳ частина функції, якої немає | косий шов |
| `scarf_joint_flow_ratio` | ↳ частина функції, якої немає | косий шов |
| `scarf_joint_speed` | ↳ частина функції, якої немає | косий шов |
| `seam_gap` | ✅ працює |  |
| `seam_position` | ◐ частково | немає aligned_back; береться aligned |
| `seam_slope_conditional` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_entire_loop` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_inner_walls` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_min_length` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_start_height` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_steps` | ↳ частина функції, якої немає | косий шов |
| `seam_slope_type` | 🔔 не працює, рушій про це каже | є лише `none` |
| `staggered_inner_seams` | 🔔 не працює, рушій про це каже | є лише `0` |
| `wipe_before_external_loop` | 🔔 не працює, рушій про це каже | є лише `0` |
| `wipe_inward` | 🔇 не працює й рушій мовчить |  |
| `wipe_inward_distance` | 🔇 не працює й рушій мовчить |  |
| `wipe_on_loops` | 🔔 не працює, рушій про це каже | є лише `0` |

## Втягування й переїзди (21 з 36)

| Параметр | Стан | Примітка |
|---|---|---|
| `deretraction_speed` | ✅ працює |  |
| `initial_layer_travel_acceleration` | ✅ працює |  |
| `initial_layer_travel_jerk` | 🔇 не працює й рушій мовчить |  |
| `initial_layer_travel_speed` | ✅ працює |  |
| `long_retractions_when_cut` | ✅ працює |  |
| `long_retractions_when_ec` | ✅ працює |  |
| `machine_max_acceleration_retracting` | ✅ працює |  |
| `machine_max_acceleration_travel` | ✅ працює |  |
| `machine_min_travel_rate` | 🔇 не працює й рушій мовчить |  |
| `max_travel_detour_distance` | ↳ частина функції, якої немає | обхід стінок |
| `reduce_crossing_wall` | 🔔 не працює, рушій про це каже | є лише `0` |
| `reduce_infill_retraction` | ✅ працює |  |
| `retract_after_wipe` | 🔇 не працює й рушій мовчить |  |
| `retract_before_wipe` | 🔇 не працює й рушій мовчить |  |
| `retract_lift_above` | 🔔 не працює, рушій про це каже | є лише `0` |
| `retract_lift_below` | 🔇 не працює й рушій мовчить |  |
| `retract_lift_enforce` | 🔔 не працює, рушій про це каже | є лише `All Surfaces` |
| `retract_restart_extra` | ✅ працює |  |
| `retract_when_changing_layer` | 🔇 не працює й рушій мовчить |  |
| `retraction_distances_when_cut` | ✅ працює |  |
| `retraction_distances_when_ec` | ✅ працює |  |
| `retraction_length` | ✅ працює |  |
| `retraction_minimum_travel` | ✅ працює |  |
| `retraction_speed` | ✅ працює |  |
| `role_based_wipe_speed` | 🔇 не працює й рушій мовчить |  |
| `travel_acceleration` | ✅ працює |  |
| `travel_jerk` | 🔇 не працює й рушій мовчить |  |
| `travel_slope` | 🔇 не працює й рушій мовчить |  |
| `travel_speed` | ✅ працює |  |
| `travel_speed_z` | ✅ працює |  |
| `use_firmware_retraction` | 🔔 не працює, рушій про це каже | є лише `0` |
| `wipe` | ✅ працює |  |
| `wipe_distance` | ✅ працює |  |
| `wipe_speed` | ✅ працює |  |
| `z_hop` | ✅ працює |  |
| `z_hop_types` | 🔇 не працює й рушій мовчить |  |

## Прискорення й ривки (16 з 24)

| Параметр | Стан | Примітка |
|---|---|---|
| `accel_to_decel_enable` | 🔇 не працює й рушій мовчить |  |
| `accel_to_decel_factor` | 🔇 не працює й рушій мовчить |  |
| `default_acceleration` | ✅ працює |  |
| `default_jerk` | 🔇 не працює й рушій мовчить |  |
| `infill_jerk` | 🔇 не працює й рушій мовчить |  |
| `initial_layer_acceleration` | ✅ працює |  |
| `initial_layer_jerk` | 🔇 не працює й рушій мовчить |  |
| `inner_wall_acceleration` | ✅ працює |  |
| `inner_wall_jerk` | 🔇 не працює й рушій мовчить |  |
| `internal_solid_infill_acceleration` | ✅ працює |  |
| `machine_max_acceleration_e` | ✅ працює |  |
| `machine_max_acceleration_extruding` | ✅ працює |  |
| `machine_max_acceleration_x` | ✅ працює |  |
| `machine_max_acceleration_y` | ✅ працює |  |
| `machine_max_acceleration_z` | ✅ працює |  |
| `machine_max_jerk_e` | ✅ працює |  |
| `machine_max_jerk_x` | ✅ працює |  |
| `machine_max_jerk_y` | ✅ працює |  |
| `machine_max_jerk_z` | ✅ працює |  |
| `outer_wall_acceleration` | ✅ працює |  |
| `outer_wall_jerk` | 🔇 не працює й рушій мовчить |  |
| `sparse_infill_acceleration` | ✅ працює |  |
| `top_surface_acceleration` | ✅ працює |  |
| `top_surface_jerk` | 🔇 не працює й рушій мовчить |  |

## Швидкості (15 з 20)

| Параметр | Стан | Примітка |
|---|---|---|
| `filament_adaptive_volumetric_speed` | 🔔 не працює, рушій про це каже | є лише `0` |
| `filament_flush_volumetric_speed` | ✅ працює |  |
| `filament_max_volumetric_speed` | ✅ працює |  |
| `gap_infill_speed` | ✅ працює |  |
| `initial_layer_infill_speed` | ✅ працює |  |
| `initial_layer_speed` | ✅ працює |  |
| `inner_wall_speed` | ✅ працює |  |
| `internal_solid_infill_speed` | ✅ працює |  |
| `ironing_speed` | ↳ частина функції, якої немає | прасування |
| `machine_max_speed_e` | ✅ працює |  |
| `machine_max_speed_x` | ✅ працює |  |
| `machine_max_speed_y` | ✅ працює |  |
| `machine_max_speed_z` | ✅ працює |  |
| `max_resonance_avoidance_speed` | ↳ частина функції, якої немає | гасіння вібрацій |
| `min_resonance_avoidance_speed` | ↳ частина функції, якої немає | гасіння вібрацій |
| `outer_wall_speed` | ✅ працює |  |
| `skirt_speed` | ✅ працює |  |
| `small_perimeter_speed` | ↳ частина функції, якої немає | малі стінки |
| `sparse_infill_speed` | ✅ працює |  |
| `top_surface_speed` | ✅ працює |  |

## Подача пластику (8 з 27)

| Параметр | Стан | Примітка |
|---|---|---|
| `adaptive_pressure_advance` | 🔔 не працює, рушій про це каже | є лише `0` |
| `adaptive_pressure_advance_model` | ↳ частина функції, якої немає | адаптивний pressure advance |
| `bottom_solid_infill_flow_ratio` | ✅ працює |  |
| `brim_flow_ratio` | 🔇 не працює й рушій мовчить |  |
| `enable_pressure_advance` | ✅ працює |  |
| `filament_density` | ✅ працює |  |
| `filament_diameter` | ✅ працює |  |
| `filament_flow_ratio` | ✅ працює |  |
| `filament_shrink` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `filament_shrinkage_compensation_z` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `first_layer_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `gap_fill_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `inner_wall_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `internal_solid_infill_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `ironing_flow` | ↳ частина функції, якої немає | прасування |
| `max_volumetric_extrusion_rate_slope` | 🔔 не працює, рушій про це каже | є лише `0` |
| `max_volumetric_extrusion_rate_slope_segment_length` | ↳ частина функції, якої немає | згладжування подачі |
| `outer_wall_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `pressure_advance` | ✅ працює |  |
| `print_flow_ratio` | ✅ працює |  |
| `set_other_flow_ratios` | 🔔 не працює, рушій про це каже | є лише `0` |
| `small_area_infill_flow_compensation` | 🔔 не працює, рушій про це каже | є лише `0` |
| `small_area_infill_flow_compensation_model` | ↳ частина функції, якої немає | подача на малих ділянках |
| `sparse_infill_flow_ratio` | ↳ частина функції, якої немає | окремі подачі (set_other_flow_ratios) |
| `spiral_finishing_flow_ratio` | ↳ частина функції, якої немає | ваза |
| `spiral_starting_flow_ratio` | ↳ частина функції, якої немає | ваза |
| `top_solid_infill_flow_ratio` | ✅ працює |  |

## Верх, низ і заповнення (12 з 63)

| Параметр | Стан | Примітка |
|---|---|---|
| `adaptive_infill_gradient` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `adaptive_infill_interior_density` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `adaptive_infill_mode` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `align_infill_direction_to_model` | 🔇 не працює й рушій мовчить |  |
| `bottom_layer_direction` | 🔔 не працює, рушій про це каже | є лише `-1` |
| `bottom_shell_layers` | ✅ працює |  |
| `bottom_shell_thickness` | ✅ працює |  |
| `bottom_surface_density` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `bottom_surface_fill_order` | 🔇 не працює й рушій мовчить |  |
| `bottom_surface_pattern` | ◐ частково | monotonic і monotonicline |
| `center_of_surface_pattern` | 🔇 не працює й рушій мовчить |  |
| `detect_narrow_internal_solid_infill` | 🔇 не працює й рушій мовчить |  |
| `ensure_vertical_shell_thickness` | 🔇 не працює й рушій мовчить |  |
| `extra_solid_infills` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `fill_multiline` | 🔔 не працює, рушій про це каже | є лише `1` |
| `filter_out_gap_fill` | 🔔 не працює, рушій про це каже | є лише `0` |
| `gap_fill_target` | 🔇 не працює й рушій мовчить |  |
| `gyroid_optimized` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `infill_anchor` | 🔇 не працює й рушій мовчить |  |
| `infill_anchor_max` | 🔇 не працює й рушій мовчить |  |
| `infill_combination` | 🔔 не працює, рушій про це каже | є лише `0` |
| `infill_combination_max_layer_height` | ↳ частина функції, якої немає | спільне заповнення шарів |
| `infill_complete_top` | 🔇 не працює й рушій мовчить |  |
| `infill_direction` | 🔔 не працює, рушій про це каже | є лише `45` |
| `infill_lock_depth` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `infill_shift_step` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `infill_wall_overlap` | 🔔 не працює, рушій про це каже | є лише `15%` |
| `interface_shells` | 🔔 не працює, рушій про це каже | є лише `0` |
| `internal_solid_infill_line_width` | ✅ працює |  |
| `internal_solid_infill_pattern` | ◐ частково | monotonic |
| `ironing_pattern` | ↳ частина функції, якої немає | прасування |
| `is_infill_first` | 🔔 не працює, рушій про це каже | є лише `0` |
| `lateral_lattice_angle_1` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `lateral_lattice_angle_2` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `lightning_prune_angle` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `lightning_straightening_angle` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `min_width_top_surface` | 🔇 не працює й рушій мовчить |  |
| `minimum_sparse_infill_area` | 🔇 не працює й рушій мовчить |  |
| `separated_infills` | 🔇 не працює й рушій мовчить |  |
| `skeleton_infill_density` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `skeleton_infill_line_width` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `skin_infill_density` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `skin_infill_depth` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `skin_infill_line_width` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `solid_infill_direction` | 🔔 не працює, рушій про це каже | є лише `45` |
| `solid_infill_rotate_template` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `sparse_infill_density` | ✅ працює |  |
| `sparse_infill_line_width` | ✅ працює |  |
| `sparse_infill_pattern` | ◐ частково | лінії, сітка, gyroid |
| `sparse_infill_rotate_template` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `sparse_infill_smooth_factor` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `symmetric_infill_y_axis` | ↳ частина функції, якої немає | інші візерунки заповнення |
| `top_bottom_infill_wall_overlap` | 🔇 не працює й рушій мовчить |  |
| `top_layer_direction` | 🔔 не працює, рушій про це каже | є лише `-1` |
| `top_shell_layers` | ✅ працює |  |
| `top_shell_thickness` | ✅ працює |  |
| `top_surface_density` | 🔔 не працює, рушій про це каже | є лише `100%` |
| `top_surface_expansion` | 🔔 не працює, рушій про це каже | є лише `0` |
| `top_surface_expansion_direction` | ↳ частина функції, якої немає | розширення верху |
| `top_surface_expansion_margin` | ↳ частина функції, якої немає | розширення верху |
| `top_surface_fill_order` | 🔇 не працює й рушій мовчить |  |
| `top_surface_line_width` | ✅ працює |  |
| `top_surface_pattern` | ◐ частково | monotonic і monotonicline |

## Спідниця й brim (7 з 18)

| Параметр | Стан | Примітка |
|---|---|---|
| `brim_ears_detection_length` | ↳ частина функції, якої немає | вушка brim |
| `brim_ears_max_angle` | ↳ частина функції, якої немає | вушка brim |
| `brim_ears_outer_only` | ↳ частина функції, якої немає | вушка brim |
| `brim_object_gap` | ✅ працює |  |
| `brim_type` | ◐ частково | немає вушок і намальованого brim |
| `brim_use_efc_outline` | 🔇 не працює й рушій мовчить |  |
| `brim_width` | ✅ працює |  |
| `combine_brims` | 🔇 не працює й рушій мовчить |  |
| `draft_shield` | 🔔 не працює, рушій про це каже | є лише `disabled` |
| `extra_brim_width` | 🔇 не працює й рушій мовчить |  |
| `leading_brim_length` | 🔇 не працює й рушій мовчить |  |
| `min_skirt_length` | ✅ працює |  |
| `single_loop_draft_shield` | ↳ частина функції, якої немає | захист від протягів |
| `skirt_distance` | ✅ працює |  |
| `skirt_height` | ✅ працює |  |
| `skirt_loops` | ✅ працює |  |
| `skirt_start_angle` | 🔇 не працює й рушій мовчить |  |
| `skirt_type` | 🔔 не працює, рушій про це каже | є лише `combined` |

## Прасування й поверхня (0 з 21)

| Параметр | Стан | Примітка |
|---|---|---|
| `fuzzy_skin` | 🔔 не працює, рушій про це каже | є лише `none` |
| `fuzzy_skin_first_layer` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_layers_between_ripple_offset` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_mode` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_noise_type` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_octaves` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_persistence` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_point_distance` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_ripple_offset` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_ripples_per_layer` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_scale` | ↳ частина функції, якої немає | ворсиста поверхня |
| `fuzzy_skin_thickness` | ↳ частина функції, якої немає | ворсиста поверхня |
| `ironing_angle` | ↳ частина функції, якої немає | прасування |
| `ironing_angle_fixed` | ↳ частина функції, якої немає | прасування |
| `ironing_inset` | ↳ частина функції, якої немає | прасування |
| `ironing_spacing` | ↳ частина функції, якої немає | прасування |
| `ironing_type` | 🔔 не працює, рушій про це каже | є лише `no ironing` |
| `zaa_dont_alternate_fill_direction` | ↳ частина функції, якої немає | висота за формою верху |
| `zaa_enabled` | 🔔 не працює, рушій про це каже | є лише `0` |
| `zaa_min_z` | ↳ частина функції, якої немає | висота за формою верху |
| `zaa_minimize_perimeter_height` | ↳ частина функції, якої немає | висота за формою верху |

## Стінки й точність (12 з 50)

| Параметр | Стан | Примітка |
|---|---|---|
| `alternate_extra_wall` | 🔔 не працює, рушій про це каже | є лише `0` |
| `detect_thin_wall` | 🔇 не працює й рушій мовчить |  |
| `enable_arc_fitting` | ✅ працює |  |
| `extrusion_rate_smoothing_external_perimeter_only` | ↳ частина функції, якої немає | згладжування подачі |
| `hole_to_polyhole` | 🔔 не працює, рушій про це каже | є лише `0` |
| `hole_to_polyhole_max_edges` | ↳ частина функції, якої немає | багатокутні отвори |
| `hole_to_polyhole_threshold` | ↳ частина функції, якої немає | багатокутні отвори |
| `hole_to_polyhole_twisted` | ↳ частина функції, якої немає | багатокутні отвори |
| `initial_layer_line_width` | ✅ працює |  |
| `initial_layer_min_bead_width` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `initial_layer_print_height` | ✅ працює |  |
| `inner_wall_line_width` | ✅ працює |  |
| `interlocking_beam` | 🔔 не працює, рушій про це каже | є лише `0` |
| `interlocking_beam_layer_count` | ↳ частина функції, якої немає | зчеплення матеріалів |
| `interlocking_beam_width` | ↳ частина функції, якої немає | зчеплення матеріалів |
| `interlocking_boundary_avoidance` | ↳ частина функції, якої немає | зчеплення матеріалів |
| `interlocking_depth` | ↳ частина функції, якої немає | зчеплення матеріалів |
| `interlocking_orientation` | ↳ частина функції, якої немає | зчеплення матеріалів |
| `layer_height` | ✅ працює |  |
| `line_width` | ✅ працює |  |
| `machine_prepare_compensation_time` | ✅ працює |  |
| `min_bead_width` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `min_feature_size` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `min_length_factor` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `only_one_wall_first_layer` | ✅ працює |  |
| `only_one_wall_top` | ✅ працює |  |
| `outer_wall_line_width` | ✅ працює |  |
| `precise_outer_wall` | 🔇 не працює й рушій мовчить |  |
| `precise_z_height` | 🔔 не працює, рушій про це каже | є лише `0` |
| `resolution` | 🔇 не працює й рушій мовчить |  |
| `slice_closing_radius` | 🔇 не працює й рушій мовчить |  |
| `slicing_mode` | 🔇 не працює й рушій мовчить |  |
| `slowdown_for_curled_perimeters` | 🔔 не працює, рушій про це каже | є лише `0` |
| `small_perimeter_threshold` | 🔔 не працює, рушій про це каже | є лише `0` |
| `spiral_mode` | ⛔ рушій відмовляється різати | ваза |
| `spiral_mode_max_xy_smoothing` | ↳ частина функції, якої немає | ваза |
| `spiral_mode_smooth` | ↳ частина функції, якої немає | ваза |
| `wall_direction` | 🔇 не працює й рушій мовчить |  |
| `wall_distribution_count` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `wall_generator` | 🔔 не працює, рушій про це каже | є лише `classic` |
| `wall_loops` | ✅ працює |  |
| `wall_maximum_deviation` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `wall_maximum_resolution` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `wall_sequence` | ◐ частково | немає inner/outer/inner; тоді відмова |
| `wall_transition_angle` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `wall_transition_filter_deviation` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `wall_transition_length` | ↳ частина функції, якої немає | стінки змінної ширини (Arachne) |
| `xy_contour_compensation` | 🔔 не працює, рушій про це каже | є лише `0` |
| `xy_hole_compensation` | 🔔 не працює, рушій про це каже | є лише `0` |
| `z_offset` | ⛔ рушій відмовляється різати | зсув по висоті |

## Принтер і G-code (20 з 40)

| Параметр | Стан | Примітка |
|---|---|---|
| `bed_exclude_area` | ✅ працює |  |
| `before_layer_change_gcode` | ✅ працює |  |
| `change_extrusion_role_gcode` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `curr_bed_type` | ✅ працює |  |
| `disable_m73` | ✅ працює |  |
| `emit_machine_limits_to_gcode` | ✅ працює |  |
| `extruder_clearance_dist_to_rod` | ↳ частина функції, якої немає | друк по одному предмету |
| `extruder_clearance_height_to_lid` | ↳ частина функції, якої немає | друк по одному предмету |
| `extruder_clearance_height_to_rod` | ↳ частина функції, якої немає | друк по одному предмету |
| `extruder_clearance_radius` | ↳ частина функції, якої немає | друк по одному предмету |
| `filament_change_extrusion_role_gcode` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `filament_end_gcode` | ✅ працює |  |
| `filament_start_gcode` | ✅ працює |  |
| `filament_type` | ✅ працює |  |
| `filament_vendor` | ✅ працює |  |
| `file_start_gcode` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `gcode_flavor` | ◐ частково | Marlin і Klipper |
| `head_wrap_detect_zone` | ✅ працює |  |
| `input_shaping_damp_x` | ↳ частина функції, якої немає | гасіння вібрацій |
| `input_shaping_damp_y` | ↳ частина функції, якої немає | гасіння вібрацій |
| `input_shaping_emit` | 🔔 не працює, рушій про це каже | є лише `0` |
| `input_shaping_freq_x` | ↳ частина функції, якої немає | гасіння вібрацій |
| `input_shaping_freq_y` | ↳ частина функції, якої немає | гасіння вібрацій |
| `input_shaping_type` | ↳ частина функції, якої немає | гасіння вібрацій |
| `layer_change_gcode` | ✅ працює |  |
| `machine_end_gcode` | ✅ працює |  |
| `machine_load_filament_time` | ✅ працює |  |
| `machine_min_extruding_rate` | 🔇 не працює й рушій мовчить |  |
| `machine_start_gcode` | ✅ працює |  |
| `nozzle_diameter` | ◐ частково | одне сопло |
| `post_process` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `print_order` | ↳ частина функції, якої немає | друк по одному предмету |
| `print_sequence` | 🔔 не працює, рушій про це каже | є лише `by layer` |
| `printable_area` | ✅ працює |  |
| `printable_height` | ✅ працює |  |
| `printing_by_object_gcode` | ↳ частина функції, якої немає | друк по одному предмету |
| `process_change_extrusion_role_gcode` | 🔔 не працює, рушій про це каже | є лише порожнє |
| `resonance_avoidance` | 🔔 не працює, рушій про це каже | є лише `0` |
| `time_lapse_gcode` | ✅ працює |  |
| `timelapse_type` | ◐ частково | немає плавного |

## Кілька матеріалів, сопел чи вежа очищення

`bottom_color_penetration_layers`, `bottom_surface_filament_id`, `change_filament_gcode`, `cooling_tube_length`, `cooling_tube_retraction`, `default_nozzle_volume_type`, `enable_belt_purge_tower`, `enable_filament_dynamic_map`, `enable_filament_ramming`, `enable_long_retraction_when_cut`, `enable_mixed_color_sublayer`, `enable_pre_heating`, `enable_prime_tower`, `enable_tower_interface_cooldown_during_tower`, `enable_tower_interface_features`, `extra_loading_move`, `extruder_ams_count`, `extruder_bed_exclude_volumes`, `extruder_colour`, `extruder_max_nozzle_count`, `extruder_nozzle_stats`, `extruder_offset`, `extruder_printable_area`, `extruder_printable_height`, `extruder_type`, `extruder_variant_list`, `filament_adhesiveness_category`, `filament_change_length`, `filament_change_length_nc`, `filament_cooling_before_tower`, `filament_cooling_final_speed`, `filament_cooling_initial_speed`, `filament_cooling_moves`, `filament_extruder_variant`, `filament_is_mixed`, `filament_is_support`, `filament_loading_speed`, `filament_loading_speed_start`, `filament_long_retractions_when_cut`, `filament_map`, `filament_map_2`, `filament_map_mode`, `filament_minimal_purge_on_wipe_tower`, `filament_mixed_components`, `filament_mixed_gradient`, `filament_mixed_gradient_curve`, `filament_mixed_gradient_per_part`, `filament_mixed_gradient_range`, `filament_mixed_sublayer_ratios`, `filament_multitool_ramming`, `filament_multitool_ramming_flow`, `filament_multitool_ramming_volume`, `filament_nozzle_map`, `filament_pre_cooling_temperature`, `filament_pre_cooling_temperature_nc`, `filament_preheat_temperature_delta`, `filament_prime_volume`, `filament_prime_volume_nc`, `filament_printable`, `filament_ramming_parameters`, `filament_ramming_travel_time`, `filament_ramming_travel_time_nc`, `filament_ramming_volumetric_speed`, `filament_ramming_volumetric_speed_nc`, `filament_retract_length_nc`, `filament_retraction_distances_when_cut`, `filament_self_index`, `filament_soluble`, `filament_stamping_distance`, `filament_stamping_loading_speed`, `filament_toolchange_delay`, `filament_tower_interface_pre_extrusion_dist`, `filament_tower_interface_pre_extrusion_length`, `filament_tower_interface_print_temp`, `filament_tower_interface_purge_volume`, `filament_tower_ironing_area`, `filament_unloading_speed`, `filament_unloading_speed_start`, `filament_volume_map`, `flush_into_infill`, `flush_into_objects`, `flush_into_support`, `flush_multiplier`, `flush_volumes_matrix`, `flush_volumes_vector`, `grab_length`, `group_algo_with_time`, `has_filament_switcher`, `high_current_on_filament_swap`, `hotend_cooling_rate`, `hotend_heating_rate`, `idle_temperature`, `inner_wall_filament_id`, `internal_solid_filament_id`, `machine_hotend_change_time`, `machine_tool_change_time`, `machine_unload_filament_time`, `manual_filament_change`, `master_extruder_id`, `mmu_segmented_region_interlocking_depth`, `mmu_segmented_region_max_width`, `nozzle_flush_dataset`, `nozzle_volume`, `nozzle_volume_type`, `ooze_prevention`, `outer_wall_filament_id`, `parking_pos_retraction`, `physical_extruder_map`, `preheat_steps`, `preheat_time`, `prime_tower_brim_width`, `prime_tower_enable_framework`, `prime_tower_flat_ironing`, `prime_tower_infill_gap`, `prime_tower_skip_points`, `prime_tower_width`, `prime_volume`, `print_extruder_id`, `print_extruder_variant`, `printer_extruder_id`, `printer_extruder_variant`, `purge_in_prime_tower`, `required_nozzle_HRC`, `retract_length_toolchange`, `retract_restart_extra_toolchange`, `single_extruder_multi_material`, `single_extruder_multi_material_priming`, `sparse_infill_filament_id`, `standby_temperature_delta`, `start_end_points`, `support_filament`, `support_interface_filament`, `support_interface_not_for_body`, `support_object_skip_flush`, `tool_change_on_wipe_tower`, `toolchange_cyclic_first_layer`, `toolchange_cyclic_order`, `toolchange_ordering`, `top_color_penetration_layers`, `top_surface_filament_id`, `wait_for_temp_on_wipe_tower`, `wipe_tower_bridging`, `wipe_tower_cone_angle`, `wipe_tower_extra_flow`, `wipe_tower_extra_rib_length`, `wipe_tower_extra_spacing`, `wipe_tower_filament`, `wipe_tower_fillet_wall`, `wipe_tower_max_purge_speed`, `wipe_tower_no_sparse_layers`, `wipe_tower_rib_width`, `wipe_tower_rotation_angle`, `wipe_tower_sparse_layers_combination`, `wipe_tower_type`, `wipe_tower_wall_type`, `wipe_tower_x`, `wipe_tower_y`, `wiping_volumes_extruders`

## Інші принтери та їхні функції

`adaptive_bed_mesh_margin`, `bed_mesh_max`, `bed_mesh_min`, `bed_mesh_probe_distance`, `belt_frame_tilt_angle`, `belt_frame_tilt_decouple`, `belt_printer`, `belt_printer_infinite_y`, `belt_purge_tower_object`, `belt_purge_tower_width`, `belt_slice_rotation`, `belt_slice_rotation_angle`, `belt_support_floor_offset`, `build_plate_tilt_x`, `build_plate_tilt_y`, `default_junction_deviation`, `enable_power_loss_recovery`, `enable_wrapping_detection`, `gcode_remap_x`, `gcode_remap_y`, `gcode_remap_z`, `machine_bed_mass_Y`, `machine_max_force_Y`, `machine_max_junction_deviation`, `machine_max_printed_mass`, `parallel_printheads_bed_exclude_areas`, `parallel_printheads_count`, `scan_first_layer`, `support_parallel_printheads`, `wrapping_detection_gcode`, `wrapping_detection_layers`, `wrapping_exclude_area`

## Службові

`activate_chamber_temp_control`, `bbl_calib_mark_logo`, `bed_custom_model`, `bed_custom_texture`, `bed_exclude_volume_mode`, `bed_exclude_volumes`, `bed_temperature_formula`, `best_object_pos`, `calib_flowrate_topinfill_special_order`, `chamber_minimal_temperature`, `compatible_printers_condition`, `cooling_filter_enabled`, `default_filament_colour`, `default_filament_profile`, `default_print_profile`, `different_settings_to_system`, `exclude_object`, `exclude_object_tolerance`, `filament_colour`, `filament_cost`, `filament_dev_ams_drying_ams_limitations`, `filament_dev_ams_drying_heat_distortion_temperature`, `filament_dev_ams_drying_temperature`, `filament_dev_ams_drying_time`, `filament_dev_chamber_drying_bed_temperature`, `filament_dev_chamber_drying_time`, `filament_dev_drying_cooling_temperature`, `filament_dev_drying_softening_temperature`, `filament_ids`, `filament_notes`, `filament_settings_id`, `filename_format`, `first_layer_print_sequence`, `gcode_add_line_number`, `gcode_comments`, `gcode_label_objects`, `gcode_skip_config_block`, `high_precision_gcode`, `inherits_group`, `machine_pause_gcode`, `max_layer_height`, `min_layer_height`, `notes`, `nozzle_height`, `nozzle_hrc`, `nozzle_temperature_range_low`, `nozzle_type`, `other_layers_print_sequence`, `other_layers_print_sequence_nums`, `preferred_orientation`, `print_compatible_printers`, `print_plugin_config_overrides`, `print_settings_id`, `printer_model`, `printer_notes`, `printer_settings_id`, `printer_structure`, `printer_technology`, `printer_variant`, `slicing_pipeline_plugin`, `support_chamber_temp_control`, `support_cooling_filter`, `support_multi_bed_types`, `template_custom_gcode`, `thumbnails`, `time_cost`, `upward_compatible_machine`, `use_3mf`, `use_relative_e_distances`, `volumetric_speed_coefficients`
