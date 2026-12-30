# Усі параметри

Усі параметри OrcaSlicer 2.5.5 і Bambu Studio 2.9.2.65 та що з ними роблять обидва рушії з цього репозиторію. Для Orca й Bambu Studio ✅ означає, що такий параметр там є. Стан рушіїв `tools/settings.py` бере з їхнього коду, а тест перевіряє, чи таблиця не застаріла. План — у [PLAN.md](PLAN.md).

Рушії читають параметри під назвами Orca. Якщо Bambu Studio називає те саме інакше, це сказано в примітці.

## Підсумок: друк одним матеріалом

| | Orca 2.5.5 | Bambu Studio 2.9.2.65 | Rattle | Blood |
|---|---:|---:|---:|---:|
| **Параметрів є** | **471** | **396** | | |
| ✅ працює | | | 217 | 172 |
| ◐ працює частково | | | 15 | 15 |
| 🔔 не працює, рушій про це каже | | | 112 | 80 |
| ≈ рушій робить по-своєму | | | 2 | 2 |
| 🔇 не працює, а рушій мовчить | | | 0 | 69 |
| ↳ належить до функції, якої немає | | | 166 | 174 |
| ⛔ рушій відмовляється різати | | | 3 | 3 |
| — немає; у профілях Orca такого параметра теж немає | | | 44 | 44 |

Окремо, бо рушії цього ще не вміють або воно не стосується нарізки:

| | Orca 2.5.5 | Bambu Studio 2.9.2.65 |
|---|---:|---:|
| Кілька матеріалів, сопел чи вежа очищення | 171 | 168 |
| Особливі принтери та їхні функції | 46 | 11 |
| Службові: назви, нотатки, кольори, мережа | 96 | 73 |

Будь-який параметр можна також вставити в G-code початку, кінця чи зміни шару як `[назва]`.

## Підтримки

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `avoid_crossing_wall_includes_support` | — | ✅ | — | — |  |
| `bridge_no_support` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `enable_support` | ✅ | ✅ | ✅ | ✅ |  |
| `enforce_support_layers` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `independent_support_layer_height` | ✅ | ✅ | ≈ | ≈ | шари підтримок завжди ті самі, що й у деталі |
| `internal_bridge_support_thickness` | — | ✅ | — | — |  |
| `max_bridge_length` | ✅ | ✅ | ↳ | ↳ | мости без підтримок |
| `project_support_bottom_z_distance` | — | ✅ | — | — |  |
| `project_support_top_z_distance` | — | ✅ | — | — |  |
| `raft_contact_distance` | ✅ | ✅ | ↳ | ↳ | пліт |
| `raft_expansion` | ✅ | ✅ | ↳ | ↳ | пліт |
| `raft_first_layer_density` | ✅ | ✅ | ↳ | ↳ | пліт |
| `raft_first_layer_expansion` | ✅ | ✅ | ↳ | ↳ | пліт |
| `raft_layers` | ✅ | ✅ | ⛔ | ⛔ | пліт |
| `small_support_perimeter_speed` | ✅ | — | ✅ | 🔇 |  |
| `small_support_perimeter_threshold` | ✅ | — | ✅ | 🔇 |  |
| `support_air_filtration` | ✅ | ✅ | ✅ | ✅ |  |
| `support_angle` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `support_base_pattern` | ✅ | ✅ | ◐ | ◐ | лише прямі лінії |
| `support_base_pattern_spacing` | ✅ | ✅ | ✅ | ✅ |  |
| `support_bottom_interface_spacing` | ✅ | ✅ | ↳ | ↳ | нижній роздільний шар |
| `support_bottom_z_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `support_critical_regions_only` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `support_expansion` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `support_flow_ratio` | ✅ | — | ✅ | 🔔 | є лише `1` |
| `support_interface_bottom_layers` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `support_interface_flow_ratio` | ✅ | — | ✅ | 🔔 | є лише `1` |
| `support_interface_loop_pattern` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `support_interface_pattern` | ✅ | ✅ | ◐ | ◐ | лише прямі лінії |
| `support_interface_spacing` | ✅ | ✅ | ✅ | ✅ |  |
| `support_interface_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `support_interface_top_layers` | ✅ | ✅ | ✅ | ✅ |  |
| `support_ironing` | ✅ | ✅ | 🔔 | 🔔 | є лише `0`; у Bambu `enable_support_ironing` |
| `support_ironing_direction` | — | ✅ | ↳ | ↳ | прасування |
| `support_ironing_flow` | ✅ | ✅ | ↳ | ↳ | прасування |
| `support_ironing_inset` | — | ✅ | ↳ | ↳ | прасування |
| `support_ironing_pattern` | ✅ | ✅ | ↳ | ↳ | прасування |
| `support_ironing_spacing` | ✅ | ✅ | ↳ | ↳ | прасування |
| `support_ironing_speed` | — | ✅ | ↳ | ↳ | прасування |
| `support_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `support_material_interface_fan_speed` | ✅ | — | 🔔 | 🔔 | є лише `-1` |
| `support_object_first_layer_gap` | ✅ | ✅ | 🔔 | 🔇 | є лише `0.2` |
| `support_object_xy_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `support_on_build_plate_only` | ✅ | ✅ | ✅ | ✅ |  |
| `support_remove_small_overhang` | ✅ | ✅ | 🔔 | 🔇 | є лише `1` |
| `support_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `support_style` | ✅ | ✅ | ◐ | ◐ | лише своє дерево |
| `support_threshold_angle` | ✅ | ✅ | ✅ | ✅ |  |
| `support_threshold_overlap` | ✅ | — | ✅ | 🔇 |  |
| `support_top_z_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `support_type` | ✅ | ✅ | ◐ | ◐ | немає підтримок лише за малюнком |
| `tree_support_angle_slow` | ✅ | — | 🔔 | 🔇 | є лише `25` |
| `tree_support_auto_brim` | ✅ | — | 🔔 | 🔇 | є лише `1` |
| `tree_support_branch_angle` | ✅ | ✅ | ✅ | ✅ |  |
| `tree_support_branch_angle_organic` | ✅ | — | ✅ | 🔇 |  |
| `tree_support_branch_diameter` | ✅ | ✅ | ✅ | ✅ |  |
| `tree_support_branch_diameter_angle` | ✅ | ✅ | ✅ | ✅ |  |
| `tree_support_branch_diameter_organic` | ✅ | — | ✅ | 🔇 |  |
| `tree_support_branch_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `tree_support_branch_distance_organic` | ✅ | — | ✅ | 🔇 |  |
| `tree_support_brim_width` | ✅ | — | 🔔 | 🔇 | є лише `3` |
| `tree_support_tip_diameter` | ✅ | ✅ | ✅ | ✅ |  |
| `tree_support_top_rate` | ✅ | — | ✅ | ✅ |  |
| `tree_support_wall_count` | ✅ | ✅ | 🔔 | 🔔 | є лише `0`, `1` |
| `tree_support_with_infill` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `unsupported_wall_last` | ✅ | — | 🔔 | 🔇 | є лише `0` |

## Обдув і охолодження

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `activate_air_filtration` | ✅ | ✅ | ✅ | ✅ |  |
| `activate_air_filtration_during_print` | ✅ | — | ✅ | ✅ |  |
| `activate_air_filtration_on_completion` | ✅ | — | ✅ | ✅ |  |
| `additional_cooling_fan_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `additional_fan_full_speed_layer` | ✅ | ✅ | ✅ | 🔇 |  |
| `aux_fan_independent_control` | — | ✅ | — | — |  |
| `aux_fan_standard_side` | — | ✅ | — | — |  |
| `auxiliary_fan` | ✅ | ✅ | ✅ | ✅ |  |
| `close_additional_fan_first_x_layers` | ✅ | ✅ | ✅ | ✅ |  |
| `close_fan_the_first_x_layers` | ✅ | ✅ | ✅ | ✅ |  |
| `close_optional_fan_first_x_layers` | — | ✅ | — | — |  |
| `complete_print_exhaust_fan_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `cooling_perimeter_transition_distance` | — | ✅ | — | — |  |
| `cooling_slowdown_logic` | — | ✅ | — | — |  |
| `dont_slow_down_outer_wall` | ✅ | ✅ | 🔔 | 🔔 | є лише `0`; у Bambu `no_slow_down_for_cooling_on_outwalls` |
| `during_print_exhaust_fan_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `enable_overhang_bridge_fan` | ✅ | ✅ | ✅ | ✅ |  |
| `fan_cooling_layer_time` | ✅ | ✅ | ✅ | ✅ |  |
| `fan_kickstart` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `fan_max_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `fan_min_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `fan_speedup_overhangs` | ✅ | — | ↳ | ↳ | розгін вентилятора наперед |
| `fan_speedup_time` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `first_x_layer_fan_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `first_x_layer_optional_fan_speed` | — | ✅ | — | — |  |
| `first_x_layer_part_fan_speed` | — | ✅ | — | — |  |
| `full_fan_speed_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_fan_speed` | ✅ | — | 🔔 | 🔔 | є лише `-1` |
| `internal_bridge_fan_speed` | ✅ | — | 🔔 | 🔔 | є лише `-1` |
| `ironing_fan_speed` | ✅ | ✅ | ↳ | ↳ | прасування |
| `optional_cooling_fan_speed` | — | ✅ | — | — |  |
| `optional_fan_full_speed_layer` | — | ✅ | — | — |  |
| `overhang_fan_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `overhang_fan_threshold` | ✅ | ✅ | ✅ | ✅ |  |
| `part_cooling_fan_min_pwm` | ✅ | — | ✅ | 🔇 |  |
| `pre_start_fan_time` | — | ✅ | — | — |  |
| `reduce_fan_stop_start_freq` | ✅ | ✅ | ✅ | ✅ |  |
| `slow_down_for_layer_cooling` | ✅ | ✅ | ✅ | ✅ |  |
| `slow_down_layer_time` | ✅ | ✅ | ✅ | ✅ |  |
| `slow_down_layers` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `slow_down_min_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `sync_auxiliary_fan_to_second_fan` | — | ✅ | — | — |  |

## Температури

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `chamber_temperature` | ✅ | ✅ | ✅ | ✅ | у Bambu `chamber_temperatures` |
| `cool_plate_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `cool_plate_temp_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `eng_plate_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `eng_plate_temp_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_flush_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `fins_extrude_safe_temp` | — | ✅ | — | — |  |
| `hot_plate_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `hot_plate_temp_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `nozzle_temperature` | ✅ | ✅ | ✅ | ✅ |  |
| `nozzle_temperature_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `nozzle_temperature_range_high` | ✅ | ✅ | ✅ | ✅ |  |
| `supertack_plate_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `supertack_plate_temp_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `temperature_vitrification` | ✅ | ✅ | ✅ | ✅ |  |
| `textured_cool_plate_temp` | ✅ | — | ✅ | ✅ |  |
| `textured_cool_plate_temp_initial_layer` | ✅ | — | ✅ | ✅ |  |
| `textured_plate_temp` | ✅ | ✅ | ✅ | ✅ |  |
| `textured_plate_temp_initial_layer` | ✅ | ✅ | ✅ | ✅ |  |

## Мости й звиси

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `adaptive_pressure_advance_bridges` | ✅ | — | ↳ | ↳ | адаптивний pressure advance |
| `adaptive_pressure_advance_overhangs` | ✅ | — | ↳ | ↳ | адаптивний pressure advance |
| `bridge_acceleration` | ✅ | — | ✅ | ✅ |  |
| `bridge_angle` | ✅ | ✅ | ◐ | ◐ | лише для зовнішніх мостів |
| `bridge_density` | ✅ | — | 🔔 | 🔔 | є лише `100%` |
| `bridge_flow` | ✅ | ✅ | ✅ | ✅ |  |
| `bridge_line_width` | ✅ | — | 🔔 | 🔇 | є лише `100%` |
| `bridge_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `counterbore_hole_bridging` | ✅ | ✅ | 🔔 | 🔔 | є лише `none` |
| `detect_overhang_wall` | ✅ | ✅ | ✅ | 🔇 |  |
| `dont_filter_internal_bridges` | ✅ | — | 🔔 | 🔇 | є лише `disabled` |
| `enable_extra_bridge_layer` | ✅ | — | 🔔 | 🔔 | є лише `disabled` |
| `enable_overhang_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `extra_perimeters_on_overhangs` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `infill_overhang_angle` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `internal_bridge_angle` | ✅ | — | ✅ | ✅ |  |
| `internal_bridge_density` | ✅ | — | 🔔 | 🔔 | є лише `100%` |
| `internal_bridge_flow` | ✅ | — | ✅ | ✅ |  |
| `internal_bridge_speed` | ✅ | — | ✅ | ✅ |  |
| `lightning_overhang_angle` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `make_overhang_printable` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `make_overhang_printable_angle` | ✅ | — | ↳ | ↳ | звиси без підтримок |
| `make_overhang_printable_hole_size` | ✅ | — | ↳ | ↳ | звиси без підтримок |
| `overhang_1_4_speed` | ✅ | ✅ | ✅ | 🔇 |  |
| `overhang_2_4_speed` | ✅ | ✅ | ✅ | 🔇 |  |
| `overhang_3_4_speed` | ✅ | ✅ | ✅ | 🔇 |  |
| `overhang_4_4_speed` | ✅ | ✅ | ✅ | 🔇 |  |
| `overhang_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `overhang_reverse` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `overhang_reverse_internal_only` | ✅ | — | ↳ | ↳ | зворотні звиси |
| `overhang_reverse_threshold` | ✅ | — | ↳ | ↳ | зворотні звиси |
| `overhang_threshold_participating_cooling` | — | ✅ | — | — |  |
| `overhang_totally_speed` | — | ✅ | — | — |  |
| `override_process_overhang_speed` | — | ✅ | — | — |  |
| `relative_bridge_angle` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `scarf_overhang_threshold` | ✅ | — | ↳ | ↳ | косий шов |
| `seam_placement_away_from_overhangs` | — | ✅ | — | — |  |
| `thick_bridges` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `thick_internal_bridges` | ✅ | — | ✅ | ✅ |  |

## Шов

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `apply_scarf_seam_on_circles` | — | ✅ | ↳ | ↳ | косий шов |
| `filament_scarf_gap` | — | ✅ | ↳ | ↳ | косий шов |
| `filament_scarf_height` | — | ✅ | ↳ | ↳ | косий шов |
| `filament_scarf_length` | — | ✅ | ↳ | ↳ | косий шов |
| `filament_scarf_seam_type` | — | ✅ | ↳ | ↳ | косий шов |
| `has_scarf_joint_seam` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `override_filament_scarf_seam_setting` | — | ✅ | ↳ | ↳ | косий шов |
| `scarf_angle_threshold` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `scarf_joint_flow_ratio` | ✅ | — | ↳ | ↳ | косий шов |
| `scarf_joint_speed` | ✅ | — | ↳ | ↳ | косий шов |
| `seam_embedded_headroom` | — | ✅ | — | — |  |
| `seam_gap` | ✅ | ✅ | ✅ | ✅ |  |
| `seam_position` | ✅ | ✅ | ◐ | ◐ | немає aligned_back; береться aligned |
| `seam_slope_conditional` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_entire_loop` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_gap` | — | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_inner_walls` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_min_length` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_start_height` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_steps` | ✅ | ✅ | ↳ | ↳ | косий шов |
| `seam_slope_type` | ✅ | ✅ | 🔔 | 🔔 | є лише `none` |
| `staggered_inner_seams` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `wipe_before_external_loop` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `wipe_inward` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `wipe_inward_distance` | ✅ | — | ↳ | ↳ | витирання всередину |
| `wipe_on_loops` | ✅ | — | 🔔 | 🔔 | є лише `0` |

## Втягування й переїзди

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `deretraction_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_travel_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_travel_jerk` | ✅ | — | ✅ | 🔇 |  |
| `initial_layer_travel_speed` | ✅ | — | ✅ | ✅ |  |
| `long_retractions_when_cut` | ✅ | ✅ | ✅ | ✅ |  |
| `long_retractions_when_ec` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_retracting` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_travel` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_min_travel_rate` | ✅ | ✅ | 🔔 | 🔇 | є лише `0` |
| `max_travel_detour_distance` | ✅ | ✅ | ↳ | ↳ | обхід стінок |
| `monotonic_travel_into_wall` | — | ✅ | — | — |  |
| `reduce_crossing_wall` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `reduce_infill_retraction` | ✅ | — | ✅ | ✅ |  |
| `reduce_infill_retraction_mode` | — | ✅ | — | — |  |
| `retract_after_wipe` | ✅ | — | ✅ | 🔇 |  |
| `retract_before_wipe` | ✅ | ✅ | ✅ | ✅ |  |
| `retract_lift_above` | ✅ | ✅ | ✅ | 🔔 | є лише `0` |
| `retract_lift_below` | ✅ | ✅ | ✅ | 🔇 |  |
| `retract_lift_enforce` | ✅ | — | 🔔 | 🔔 | є лише `All Surfaces` |
| `retract_restart_extra` | ✅ | ✅ | ✅ | ✅ |  |
| `retract_when_changing_layer` | ✅ | ✅ | ✅ | 🔇 |  |
| `retraction_distances_when_cut` | ✅ | ✅ | ✅ | ✅ |  |
| `retraction_distances_when_ec` | ✅ | ✅ | ✅ | ✅ |  |
| `retraction_length` | ✅ | ✅ | ✅ | ✅ |  |
| `retraction_minimum_travel` | ✅ | ✅ | ✅ | ✅ |  |
| `retraction_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `role_based_wipe_speed` | ✅ | ✅ | ✅ | ✅ | у Bambu `role_base_wipe_speed` |
| `travel_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `travel_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `travel_short_distance_acceleration` | — | ✅ | — | — |  |
| `travel_slope` | ✅ | — | ✅ | 🔇 |  |
| `travel_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `travel_speed_z` | ✅ | ✅ | ✅ | ✅ |  |
| `use_firmware_retraction` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `wipe` | ✅ | ✅ | ✅ | ✅ |  |
| `wipe_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `wipe_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `z_hop` | ✅ | ✅ | ✅ | ✅ |  |
| `z_hop_types` | ✅ | ✅ | ✅ | 🔇 |  |

## Прискорення й ривки

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `accel_to_decel_enable` | ✅ | ✅ | ✅ | 🔇 |  |
| `accel_to_decel_factor` | ✅ | ✅ | ✅ | 🔇 |  |
| `default_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `default_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `infill_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `initial_layer_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `inner_wall_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `inner_wall_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `internal_solid_infill_acceleration` | ✅ | — | ✅ | ✅ |  |
| `machine_max_acceleration_e` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_extruding` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_x` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_y` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_acceleration_z` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_jerk_e` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_jerk_x` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_jerk_y` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_jerk_z` | ✅ | ✅ | ✅ | ✅ |  |
| `outer_wall_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `outer_wall_jerk` | ✅ | ✅ | ✅ | 🔇 |  |
| `sparse_infill_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `top_surface_acceleration` | ✅ | ✅ | ✅ | ✅ |  |
| `top_surface_jerk` | ✅ | ✅ | ✅ | 🔇 |  |

## Швидкості

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `circle_compensation_speed` | — | ✅ | ↳ | ↳ | корекція кіл |
| `filament_adaptive_volumetric_speed` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `filament_flush_volumetric_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_ironing_speed` | ✅ | — | ↳ | ↳ | прасування |
| `filament_max_volumetric_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `gap_infill_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_infill_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `inner_wall_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `internal_solid_infill_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `ironing_speed` | ✅ | ✅ | ↳ | ↳ | прасування |
| `machine_max_speed_e` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_speed_x` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_speed_y` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_max_speed_z` | ✅ | ✅ | ✅ | ✅ |  |
| `max_resonance_avoidance_speed` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `min_resonance_avoidance_speed` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `outer_wall_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `skirt_speed` | ✅ | — | ✅ | ✅ |  |
| `slowdown_end_speed` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `slowdown_start_speed` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `small_perimeter_speed` | ✅ | ✅ | ✅ | ↳ | малі стінки |
| `smooth_speed_discontinuity_area` | — | ✅ | — | — |  |
| `sparse_infill_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `top_surface_speed` | ✅ | ✅ | ✅ | ✅ |  |
| `vertical_shell_speed` | — | ✅ | — | — |  |
| `z_direction_outwall_speed_continuous` | — | ✅ | — | — |  |

## Подача пластику

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `adaptive_pressure_advance` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `adaptive_pressure_advance_model` | ✅ | — | ↳ | ↳ | адаптивний pressure advance |
| `bottom_solid_infill_flow_ratio` | ✅ | ✅ | ✅ | ✅ | у Bambu `initial_layer_flow_ratio` |
| `brim_flow_ratio` | ✅ | — | ✅ | 🔇 |  |
| `enable_pressure_advance` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_density` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_diameter` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_flow_ratio` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_ironing_flow` | ✅ | — | ↳ | ↳ | прасування |
| `filament_shrink` | ✅ | ✅ | 🔔 | 🔔 | є лише `100%` |
| `filament_shrinkage_compensation_z` | ✅ | — | 🔔 | 🔔 | є лише `100%` |
| `first_layer_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `gap_fill_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `inner_wall_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `internal_solid_infill_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `ironing_flow` | ✅ | ✅ | ↳ | ↳ | прасування |
| `max_volumetric_extrusion_rate_slope` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `max_volumetric_extrusion_rate_slope_negative` | — | ✅ | ↳ | ↳ | згладжування подачі |
| `max_volumetric_extrusion_rate_slope_positive` | — | ✅ | ↳ | ↳ | згладжування подачі |
| `max_volumetric_extrusion_rate_slope_segment_length` | ✅ | — | ↳ | ↳ | згладжування подачі |
| `outer_wall_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `pressure_advance` | ✅ | ✅ | ✅ | ✅ |  |
| `print_flow_ratio` | ✅ | ✅ | ✅ | ✅ |  |
| `set_other_flow_ratios` | ✅ | — | ✅ | 🔔 | є лише `0` |
| `small_area_infill_flow_compensation` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `small_area_infill_flow_compensation_model` | ✅ | — | ↳ | ↳ | подача на малих ділянках |
| `sparse_infill_flow_ratio` | ✅ | — | ✅ | ↳ | окремі подачі (set_other_flow_ratios) |
| `spiral_finishing_flow_ratio` | ✅ | — | ↳ | ↳ | ваза |
| `spiral_starting_flow_ratio` | ✅ | — | ↳ | ↳ | ваза |
| `top_solid_infill_flow_ratio` | ✅ | ✅ | ✅ | ✅ |  |

## Верх, низ і заповнення

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `adaptive_infill_gradient` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `adaptive_infill_interior_density` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `adaptive_infill_mode` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `align_infill_direction_to_model` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `bottom_layer_direction` | ✅ | — | 🔔 | 🔔 | є лише `-1` |
| `bottom_shell_layers` | ✅ | ✅ | ✅ | ✅ |  |
| `bottom_shell_thickness` | ✅ | ✅ | ✅ | ✅ |  |
| `bottom_surface_density` | ✅ | ✅ | 🔔 | 🔔 | є лише `100%` |
| `bottom_surface_fill_order` | ✅ | — | 🔔 | 🔇 | є лише `default` |
| `bottom_surface_pattern` | ✅ | ✅ | ◐ | ◐ | monotonic і monotonicline |
| `center_of_surface_pattern` | ✅ | — | 🔔 | 🔇 | є лише `each_surface` |
| `conformal_infill` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `detect_floating_vertical_shell` | — | ✅ | — | — |  |
| `detect_narrow_internal_solid_infill` | ✅ | ✅ | ≈ | ≈ | вузькі місця завжди прямими лініями |
| `elefant_foot_layers_density` | ✅ | — | 🔔 | 🔇 | є лише `100%` |
| `embedding_wall_into_infill` | — | ✅ | — | — |  |
| `ensure_vertical_shell_thickness` | ✅ | ✅ | 🔔 | 🔇 | є лише `ensure_all` |
| `extra_solid_infills` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `fill_multiline` | ✅ | ✅ | 🔔 | 🔔 | є лише `1` |
| `filter_out_gap_fill` | ✅ | ✅ | ✅ | 🔔 | є лише `0` |
| `gap_fill_target` | ✅ | — | 🔔 | 🔇 | є лише `nowhere` |
| `gyroid_optimized` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `infill_anchor` | ✅ | ✅ | 🔔 | 🔇 | є лише `400%`; у Bambu `sparse_infill_anchor` |
| `infill_anchor_max` | ✅ | ✅ | 🔔 | 🔇 | є лише `20`; у Bambu `sparse_infill_anchor_max` |
| `infill_combination` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `infill_combination_max_layer_height` | ✅ | — | ↳ | ↳ | спільне заповнення шарів |
| `infill_complete_top` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `infill_direction` | ✅ | ✅ | 🔔 | 🔔 | є лише `45` |
| `infill_instead_top_bottom_surfaces` | — | ✅ | — | — |  |
| `infill_lock_depth` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `infill_rotate_step` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `infill_shift_step` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `infill_wall_overlap` | ✅ | ✅ | 🔔 | 🔔 | є лише `15%` |
| `initial_layer_infill_line_width` | — | ✅ | — | — |  |
| `interface_shells` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `internal_solid_infill_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `internal_solid_infill_pattern` | ✅ | ✅ | ◐ | ◐ | monotonic |
| `ironing_pattern` | ✅ | ✅ | ↳ | ↳ | прасування |
| `is_infill_first` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `lateral_lattice_angle_1` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення; у Bambu `sparse_infill_lattice_angle_1` |
| `lateral_lattice_angle_2` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення; у Bambu `sparse_infill_lattice_angle_2` |
| `lightning_prune_angle` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `lightning_straightening_angle` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `locked_skeleton_infill_pattern` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `locked_skin_infill_pattern` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `min_width_top_surface` | ✅ | — | 🔔 | 🔇 | є лише `300%` |
| `minimum_sparse_infill_area` | ✅ | ✅ | ✅ | 🔇 |  |
| `modifier_ignore_infill` | — | ✅ | — | — |  |
| `separated_infills` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `skeleton_infill_density` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `skeleton_infill_line_width` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `skin_infill_density` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `skin_infill_depth` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `skin_infill_line_width` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `solid_infill_direction` | ✅ | — | 🔔 | 🔔 | є лише `45` |
| `solid_infill_rotate_template` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `sparse_infill_density` | ✅ | ✅ | ✅ | ✅ |  |
| `sparse_infill_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `sparse_infill_pattern` | ✅ | ✅ | ◐ | ◐ | лінії, сітка, gyroid |
| `sparse_infill_rotate_template` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `sparse_infill_smooth_factor` | ✅ | — | ↳ | ↳ | інші візерунки заповнення |
| `sub_top_surface_pattern` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `symmetric_infill_y_axis` | ✅ | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `top_bottom_infill_wall_overlap` | ✅ | — | 🔔 | 🔇 | є лише `15%`, `25%` |
| `top_layer_direction` | ✅ | — | 🔔 | 🔔 | є лише `-1` |
| `top_shell_layers` | ✅ | ✅ | ✅ | ✅ |  |
| `top_shell_thickness` | ✅ | ✅ | ✅ | ✅ |  |
| `top_surface_density` | ✅ | ✅ | 🔔 | 🔔 | є лише `100%` |
| `top_surface_expansion` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `top_surface_expansion_direction` | ✅ | — | ↳ | ↳ | розширення верху |
| `top_surface_expansion_margin` | ✅ | — | ↳ | ↳ | розширення верху |
| `top_surface_fill_order` | ✅ | — | 🔔 | 🔇 | є лише `default` |
| `top_surface_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `top_surface_pattern` | ✅ | ✅ | ◐ | ◐ | monotonic і monotonicline |

## Спідниця й brim

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `brim_ears` | ✅ | — | ↳ | ↳ | вушка brim |
| `brim_ears_detection_length` | ✅ | — | ↳ | ↳ | вушка brim |
| `brim_ears_max_angle` | ✅ | — | ↳ | ↳ | вушка brim |
| `brim_ears_outer_only` | ✅ | — | ↳ | ↳ | вушка brim |
| `brim_object_gap` | ✅ | ✅ | ✅ | ✅ |  |
| `brim_type` | ✅ | ✅ | ◐ | ◐ | немає вушок і намальованого brim |
| `brim_use_efc_outline` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `brim_width` | ✅ | ✅ | ✅ | ✅ |  |
| `combine_brims` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `draft_shield` | ✅ | ✅ | 🔔 | 🔔 | є лише `disabled` |
| `extra_brim_width` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `leading_brim_length` | ✅ | — | 🔔 | 🔇 | є лише `0` |
| `min_skirt_length` | ✅ | — | ✅ | ✅ |  |
| `single_loop_draft_shield` | ✅ | — | ↳ | ↳ | захист від протягів |
| `skirt_distance` | ✅ | ✅ | ✅ | ✅ |  |
| `skirt_height` | ✅ | ✅ | ✅ | ✅ |  |
| `skirt_loops` | ✅ | ✅ | ✅ | ✅ |  |
| `skirt_per_object` | — | ✅ | — | — |  |
| `skirt_start_angle` | ✅ | — | 🔔 | 🔇 | є лише `-135` |
| `skirt_type` | ✅ | — | 🔔 | 🔔 | є лише `combined` |

## Прасування й поверхня

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `fuzzy_skin` | ✅ | ✅ | 🔔 | 🔔 | є лише `none` |
| `fuzzy_skin_first_layer` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_layers_between_ripple_offset` | ✅ | — | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_mode` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_noise_type` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_octaves` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_persistence` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_point_distance` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_ripple_offset` | ✅ | — | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_ripples_per_layer` | ✅ | — | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_scale` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `fuzzy_skin_thickness` | ✅ | ✅ | ↳ | ↳ | ворсиста поверхня |
| `ironing_angle` | ✅ | ✅ | ↳ | ↳ | прасування; у Bambu `ironing_direction` |
| `ironing_angle_fixed` | ✅ | — | ↳ | ↳ | прасування |
| `ironing_expansion` | ✅ | — | ↳ | ↳ | прасування |
| `ironing_inset` | ✅ | ✅ | ↳ | ↳ | прасування |
| `ironing_spacing` | ✅ | ✅ | ↳ | ↳ | прасування |
| `ironing_type` | ✅ | ✅ | 🔔 | 🔔 | є лише `no ironing` |
| `zaa_dont_alternate_fill_direction` | ✅ | — | ↳ | ↳ | висота за формою верху |
| `zaa_enabled` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `zaa_min_z` | ✅ | — | ↳ | ↳ | висота за формою верху |
| `zaa_minimize_perimeter_height` | ✅ | — | ↳ | ↳ | висота за формою верху |

## Стінки й точність

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `adaptive_layer_height` | ✅ | ✅ | 🔔 | 🔇 | є лише `0` |
| `alternate_extra_wall` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `circle_compensation_manual_offset` | — | ✅ | ↳ | ↳ | корекція кіл |
| `detect_thin_wall` | ✅ | ✅ | 🔔 | 🔇 | є лише `0` |
| `elefant_foot_compensation` | ✅ | ✅ | ✅ | ✅ |  |
| `elefant_foot_compensation_layers` | ✅ | — | 🔔 | 🔔 | є лише `1` |
| `enable_arc_fitting` | ✅ | ✅ | ✅ | ✅ |  |
| `enable_circle_compensation` | — | ✅ | — | — |  |
| `extrusion_rate_smoothing_external_perimeter_only` | ✅ | — | ↳ | ↳ | згладжування подачі |
| `hole_coef_1` | — | ✅ | ↳ | ↳ | корекція кіл |
| `hole_coef_2` | — | ✅ | ↳ | ↳ | корекція кіл |
| `hole_coef_3` | — | ✅ | ↳ | ↳ | корекція кіл |
| `hole_limit_max` | — | ✅ | ↳ | ↳ | корекція кіл |
| `hole_limit_min` | — | ✅ | ↳ | ↳ | корекція кіл |
| `hole_to_polyhole` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `hole_to_polyhole_max_edges` | ✅ | — | ↳ | ↳ | багатокутні отвори |
| `hole_to_polyhole_threshold` | ✅ | — | ↳ | ↳ | багатокутні отвори |
| `hole_to_polyhole_twisted` | ✅ | — | ↳ | ↳ | багатокутні отвори |
| `initial_layer_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `initial_layer_min_bead_width` | ✅ | — | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `initial_layer_print_height` | ✅ | ✅ | ✅ | ✅ |  |
| `inner_wall_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `interlocking_beam` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `interlocking_beam_layer_count` | ✅ | ✅ | ↳ | ↳ | зчеплення матеріалів |
| `interlocking_beam_width` | ✅ | ✅ | ↳ | ↳ | зчеплення матеріалів |
| `interlocking_boundary_avoidance` | ✅ | ✅ | ↳ | ↳ | зчеплення матеріалів |
| `interlocking_depth` | ✅ | ✅ | ↳ | ↳ | зчеплення матеріалів |
| `interlocking_orientation` | ✅ | ✅ | ↳ | ↳ | зчеплення матеріалів |
| `layer_height` | ✅ | ✅ | ✅ | ✅ |  |
| `line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_prepare_compensation_time` | ✅ | ✅ | ✅ | ✅ |  |
| `min_bead_width` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `min_feature_size` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `min_length_factor` | ✅ | — | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `only_one_wall_first_layer` | ✅ | ✅ | ✅ | ✅ |  |
| `only_one_wall_top` | ✅ | ✅ | ✅ | ✅ | у Bambu `top_one_wall_type` |
| `outer_wall_line_width` | ✅ | ✅ | ✅ | ✅ |  |
| `precise_outer_wall` | ✅ | ✅ | 🔔 | 🔇 | є лише `1` |
| `precise_z_height` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `resolution` | ✅ | ✅ | 🔔 | 🔇 | є лише `0.01`, `0.012` |
| `slice_closing_radius` | ✅ | ✅ | 🔔 | 🔇 | є лише `0.049` |
| `slicing_mode` | ✅ | ✅ | 🔔 | 🔇 | є лише `regular` |
| `slowdown_for_curled_perimeters` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `small_perimeter_threshold` | ✅ | ✅ | ✅ | 🔔 | є лише `0` |
| `spiral_mode` | ✅ | ✅ | ⛔ | ⛔ | ваза |
| `spiral_mode_max_xy_smoothing` | ✅ | ✅ | ↳ | ↳ | ваза |
| `spiral_mode_smooth` | ✅ | ✅ | ↳ | ↳ | ваза |
| `wall_direction` | ✅ | — | ✅ | 🔇 |  |
| `wall_distribution_count` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `wall_generator` | ✅ | ✅ | 🔔 | 🔔 | є лише `classic` |
| `wall_loops` | ✅ | ✅ | ✅ | ✅ |  |
| `wall_maximum_deviation` | ✅ | — | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `wall_maximum_resolution` | ✅ | — | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `wall_sequence` | ✅ | ✅ | ◐ | ◐ | немає inner/outer/inner; тоді відмова |
| `wall_transition_angle` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `wall_transition_filter_deviation` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `wall_transition_length` | ✅ | ✅ | ↳ | ↳ | стінки змінної ширини (Arachne) |
| `xy_contour_compensation` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `xy_hole_compensation` | ✅ | ✅ | 🔔 | 🔔 | є лише `0` |
| `z_offset` | ✅ | — | ⛔ | ⛔ | зсув по висоті |

## Принтер, G-code та інше

| Параметр | Orca | Bambu | Rattle | Blood | Примітка |
|---|:-:|:-:|:-:|:-:|---|
| `bed_exclude_area` | ✅ | ✅ | ✅ | ✅ |  |
| `bed_heat_soak_area` | — | ✅ | — | — |  |
| `before_layer_change_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `change_extrusion_role_gcode` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `conformal_hub_radius` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `conformal_link_flip_layers` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `conformal_link_keep_layers` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `conformal_pole` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `conformal_ray_count` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `conformal_stagger` | — | ✅ | ↳ | ↳ | інші візерунки заповнення |
| `counter_coef_1` | — | ✅ | ↳ | ↳ | корекція кіл |
| `counter_coef_2` | — | ✅ | ↳ | ↳ | корекція кіл |
| `counter_coef_3` | — | ✅ | ↳ | ↳ | корекція кіл |
| `counter_limit_max` | — | ✅ | ↳ | ↳ | корекція кіл |
| `counter_limit_min` | — | ✅ | ↳ | ↳ | корекція кіл |
| `curr_bed_type` | ✅ | ✅ | ✅ | ✅ |  |
| `default_wipe_tower_pos` | — | ✅ | — | — |  |
| `diameter_limit` | — | ✅ | ↳ | ↳ | корекція кіл |
| `disable_m73` | ✅ | — | ✅ | ✅ |  |
| `emit_machine_limits_to_gcode` | ✅ | — | ✅ | ✅ |  |
| `enable_height_slowdown` | — | ✅ | — | — |  |
| `enable_order_independent_overlap_carving` | — | ✅ | — | — |  |
| `extruder_clearance_dist_to_rod` | ✅ | ✅ | ↳ | ↳ | друк по одному предмету |
| `extruder_clearance_height_to_lid` | ✅ | ✅ | ↳ | ↳ | друк по одному предмету |
| `extruder_clearance_height_to_rod` | ✅ | ✅ | ↳ | ↳ | друк по одному предмету |
| `extruder_clearance_radius` | ✅ | ✅ | ↳ | ↳ | друк по одному предмету; у Bambu `extruder_clearance_max_radius` |
| `farthest_point_timelapse` | ✅ | ✅ | 🔔 | 🔇 | є лише `0` |
| `filament_change_extrusion_role_gcode` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `filament_end_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_ironing_inset` | ✅ | — | ↳ | ↳ | прасування |
| `filament_ironing_spacing` | ✅ | — | ↳ | ↳ | прасування |
| `filament_start_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_type` | ✅ | ✅ | ✅ | ✅ |  |
| `filament_vendor` | ✅ | ✅ | ✅ | ✅ |  |
| `file_start_gcode` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `gcode_flavor` | ✅ | ✅ | ◐ | ◐ | Marlin і Klipper |
| `head_wrap_detect_zone` | ✅ | ✅ | ✅ | ✅ |  |
| `impact_strength_z` | — | ✅ | — | — |  |
| `input_shaping_damp_x` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `input_shaping_damp_y` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `input_shaping_emit` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `input_shaping_freq_x` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `input_shaping_freq_y` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `input_shaping_type` | ✅ | — | ↳ | ↳ | гасіння вібрацій |
| `layer_change_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_end_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_load_filament_time` | ✅ | ✅ | ✅ | ✅ |  |
| `machine_min_extruding_rate` | ✅ | ✅ | 🔔 | 🔇 | є лише `0` |
| `machine_start_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `nozzle_diameter` | ✅ | ✅ | ◐ | ◐ | одне сопло |
| `periodic_modifier` | — | ✅ | — | — |  |
| `periodic_modifier_apply_layers` | — | ✅ | ↳ | ↳ | періодичний модифікатор |
| `periodic_modifier_skip_layers` | — | ✅ | ↳ | ↳ | періодичний модифікатор |
| `post_process` | ✅ | ✅ | 🔔 | 🔔 | є лише порожнє |
| `print_in_clockwise` | — | ✅ | — | — |  |
| `print_order` | ✅ | — | ↳ | ↳ | друк по одному предмету |
| `print_sequence` | ✅ | ✅ | 🔔 | 🔔 | є лише `by layer` |
| `printable_area` | ✅ | ✅ | ✅ | ✅ |  |
| `printable_height` | ✅ | ✅ | ✅ | ✅ |  |
| `printing_by_object_gcode` | ✅ | ✅ | ↳ | ↳ | друк по одному предмету |
| `process_change_extrusion_role_gcode` | ✅ | — | 🔔 | 🔔 | є лише порожнє |
| `resonance_avoidance` | ✅ | — | 🔔 | 🔔 | є лише `0` |
| `slowdown_end_acc` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `slowdown_end_height` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `slowdown_start_acc` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `slowdown_start_height` | — | ✅ | ↳ | ↳ | сповільнення за висотою |
| `smooth_coefficient` | — | ✅ | — | — |  |
| `time_lapse_gcode` | ✅ | ✅ | ✅ | ✅ |  |
| `timelapse_type` | ✅ | ✅ | ◐ | ◐ | немає плавного |
| `top_area_threshold` | — | ✅ | — | — |  |
| `top_z_overrides_xy_distance` | — | ✅ | — | — |  |

## Кілька матеріалів, сопел чи вежа очищення

**Orca й Bambu Studio:** `bottom_color_penetration_layers`, `change_filament_gcode`, `default_nozzle_volume_type`, `enable_filament_dynamic_map`, `enable_long_retraction_when_cut`, `enable_mixed_color_sublayer`, `enable_pre_heating`, `enable_prime_tower`, `enable_tower_interface_features`, `extruder`, `extruder_ams_count`, `extruder_colour`, `extruder_max_nozzle_count`, `extruder_nozzle_count`, `extruder_nozzle_stats`, `extruder_nozzle_volume_type`, `extruder_offset`, `extruder_printable_area`, `extruder_printable_height`, `extruder_type`, `extruder_variant_list`, `filament_adhesiveness_category`, `filament_change_length`, `filament_change_length_nc`, `filament_cooling_before_tower`, `filament_extruder_compatibility`, `filament_extruder_id`, `filament_extruder_variant`, `filament_flush_temp_fast`, `filament_is_mixed`, `filament_is_support`, `filament_map`, `filament_map_2`, `filament_map_mode`, `filament_minimal_purge_on_wipe_tower`, `filament_mixed_components`, `filament_mixed_gradient`, `filament_mixed_gradient_curve`, `filament_mixed_gradient_per_part`, `filament_mixed_gradient_range`, `filament_mixed_sublayer_ratios`, `filament_multi_colour`, `filament_nozzle_map`, `filament_pre_cooling_temperature`, `filament_pre_cooling_temperature_nc`, `filament_preheat_temperature_delta`, `filament_prime_volume`, `filament_prime_volume_nc`, `filament_printable`, `filament_ramming_travel_time`, `filament_ramming_travel_time_nc`, `filament_ramming_volumetric_speed`, `filament_ramming_volumetric_speed_nc`, `filament_retract_length_nc`, `filament_self_index`, `filament_soluble`, `filament_tower_interface_pre_extrusion_dist`, `filament_tower_interface_pre_extrusion_length`, `filament_tower_interface_print_temp`, `filament_tower_interface_purge_volume`, `filament_tower_ironing_area`, `filament_volume_map`, `first_layer_sequence_choice`, `flush_into_infill`, `flush_into_objects`, `flush_into_support`, `flush_multiplier`, `flush_multiplier_fast`, `flush_volumes_matrix`, `flush_volumes_vector`, `grab_length`, `group_algo_with_time`, `handle_hotend_as_extruder`, `has_filament_switcher`, `hotend_cooling_rate`, `hotend_heating_rate`, `internal_solid_filament_id`, `machine_hotend_change_time`, `machine_tool_change_time`, `machine_unload_filament_time`, `master_extruder_id`, `mmu_segmented_region_interlocking_depth`, `mmu_segmented_region_max_width`, `nozzle_flush_dataset`, `nozzle_volume`, `nozzle_volume_type`, `ooze_prevention`, `other_layers_sequence_choice`, `outer_wall_filament_id`, `physical_extruder_map`, `prime_tower_brim_width`, `prime_tower_enable_framework`, `prime_tower_flat_ironing`, `prime_tower_infill_gap`, `prime_tower_skip_points`, `prime_tower_width`, `prime_volume`, `prime_volume_mode`, `print_extruder_id`, `print_extruder_variant`, `printer_extruder_id`, `printer_extruder_variant`, `required_nozzle_HRC`, `retract_length_toolchange`, `retract_restart_extra_toolchange`, `single_extruder_multi_material`, `sparse_infill_filament_id`, `standby_temperature_delta`, `start_end_points`, `support_fast_purge_mode`, `support_filament`, `support_interface_filament`, `support_interface_not_for_body`, `support_object_skip_flush`, `top_color_penetration_layers`, `wipe_tower_bridging`, `wipe_tower_extra_rib_length`, `wipe_tower_fillet_wall`, `wipe_tower_no_sparse_layers`, `wipe_tower_rib_width`, `wipe_tower_rotation_angle`, `wipe_tower_wall_type`, `wipe_tower_x`, `wipe_tower_y`

**Лише Orca:** `bottom_surface_filament_id`, `cooling_tube_length`, `cooling_tube_retraction`, `deretract_speed_extruder_change`, `enable_belt_purge_tower`, `enable_filament_ramming`, `enable_tower_interface_cooldown_during_tower`, `extra_loading_move`, `extruder_bed_exclude_volumes`, `filament_cooling_final_speed`, `filament_cooling_initial_speed`, `filament_cooling_moves`, `filament_loading_speed`, `filament_loading_speed_start`, `filament_max_temperature_drop_when_ec`, `filament_multitool_ramming`, `filament_multitool_ramming_flow`, `filament_multitool_ramming_volume`, `filament_ramming_parameters`, `filament_stamping_distance`, `filament_stamping_loading_speed`, `filament_toolchange_delay`, `filament_unloading_speed`, `filament_unloading_speed_start`, `high_current_on_filament_swap`, `idle_temperature`, `inner_wall_filament_id`, `manual_filament_change`, `parking_pos_retraction`, `preheat_steps`, `preheat_time`, `purge_in_prime_tower`, `single_extruder_multi_material_priming`, `tool_change_on_wipe_tower`, `toolchange_cyclic_first_layer`, `toolchange_cyclic_order`, `toolchange_ordering`, `top_surface_filament_id`, `wait_for_temp_on_wipe_tower`, `wipe_tower_cone_angle`, `wipe_tower_extra_flow`, `wipe_tower_extra_spacing`, `wipe_tower_filament`, `wipe_tower_max_purge_speed`, `wipe_tower_sparse_layers_combination`, `wipe_tower_type`, `wiping_volumes_extruders`

**Лише Bambu Studio:** `ams_filament_load_time_ams`, `ams_filament_load_time_ams_lite`, `ams_filament_load_time_n3f_s`, `ams_filament_unload_time_ams`, `ams_filament_unload_time_ams_lite`, `ams_filament_unload_time_n3f_s`, `ams_nozzle_idx`, `cross_part_color_penetration`, `default_ams_type`, `extruder_nozzle_diameter`, `extruder_nozzle_slot`, `extruder_nozzle_stats_new`, `filament_diameter_map`, `filament_idle_travel_cooling_enabled`, `filament_metal_stickiness`, `filament_pre_heating_enabled`, `filament_prime_tower_speed_factor_curve`, `filament_velocity_adaptation_factor`, `hotend_cooling_rate_on_rack`, `min_temperature_when_ec`, `multi_nozzle_diameter_mode`, `prime_tower_acceleration`, `prime_tower_feedrate_factor`, `prime_tower_ironing_speed`, `prime_tower_lift_height`, `prime_tower_lift_speed`, `prime_tower_line_ironing`, `prime_tower_line_width`, `prime_tower_max_speed`, `prime_tower_ramming_line_width`, `prime_tower_side_scrape`, `prime_tower_side_scrape_along_length`, `prime_tower_side_scrape_face`, `prime_tower_side_scrape_height`, `prime_tower_side_scrape_length`, `prime_tower_side_scrape_point_spacing`, `prime_tower_side_scrape_speed`, `prime_tower_side_scrape_wall_gap`, `prime_tower_tail_slowdown_volume`, `prime_tower_tail_speed_factor`, `prime_tower_wipe_distance`, `prime_tower_wipe_speed`, `printer_nozzle_diameter_mode`, `process_nozzle_diameter_mode`

## Особливі принтери та їхні функції

**Orca й Bambu Studio:** `enable_wrapping_detection`, `machine_bed_mass_Y`, `machine_max_force_Y`, `machine_max_printed_mass`, `scan_first_layer`, `spaghetti_detector`, `wrapping_detection_gcode`, `wrapping_detection_layers`, `wrapping_exclude_area`

**Лише Orca:** `adaptive_bed_mesh_margin`, `bed_mesh_max`, `bed_mesh_min`, `bed_mesh_probe_distance`, `belt_frame_tilt_angle`, `belt_frame_tilt_decouple`, `belt_printer`, `belt_printer_infinite_y`, `belt_purge_tower_object`, `belt_purge_tower_width`, `belt_slice_rotation`, `belt_slice_rotation_angle`, `belt_support_floor_offset`, `build_plate_tilt_x`, `build_plate_tilt_y`, `default_junction_deviation`, `enable_power_loss_recovery`, `imex_carriage_margin`, `imex_firmware_managed_zones`, `imex_gantry_count`, `imex_head_filament_map`, `imex_mode_active_tools`, `imex_mode_gcodes`, `imex_mode_names`, `imex_nozzle_clearance_x`, `imex_nozzle_clearance_y`, `imex_parallel_mode`, `imex_tool_layout`, `imex_tools_per_gantry`, `imex_viz_theme`, `is_imex`, `machine_max_junction_deviation`, `parallel_printheads_bed_exclude_areas`, `parallel_printheads_count`, `pellet_flow_coefficient`, `pellet_modded_printer`, `support_parallel_printheads`

**Лише Bambu Studio:** `effect_plate_temp`, `effect_plate_temp_initial_layer`

## Службові: назви, нотатки, кольори, мережа

**Orca й Bambu Studio:** `bed_custom_model`, `bed_custom_texture`, `bed_temperature_formula`, `best_object_pos`, `compatible_machine_expression_group`, `compatible_printers`, `compatible_printers_condition`, `compatible_prints`, `compatible_prints_condition`, `compatible_process_expression_group`, `cooling_filter_enabled`, `default_filament_colour`, `default_filament_profile`, `default_print_profile`, `different_settings_to_system`, `exclude_object`, `fan_direction`, `filament_colour`, `filament_colour_type`, `filament_cost`, `filament_dev_ams_drying_ams_limitations`, `filament_dev_ams_drying_heat_distortion_temperature`, `filament_dev_ams_drying_temperature`, `filament_dev_ams_drying_time`, `filament_dev_chamber_drying_bed_temperature`, `filament_dev_chamber_drying_time`, `filament_dev_drying_cooling_temperature`, `filament_dev_drying_softening_temperature`, `filament_dev_value_count`, `filament_ids`, `filament_notes`, `filament_settings_id`, `filename_format`, `first_layer_print_sequence`, `gcode_add_line_number`, `host_type`, `inherits`, `inherits_group`, `machine_pause_gcode`, `max_layer_height`, `min_layer_height`, `nozzle_height`, `nozzle_temperature_range_low`, `other_layers_print_sequence`, `other_layers_print_sequence_nums`, `preset_name`, `preset_names`, `print_compatible_printers`, `print_host`, `print_host_webui`, `print_settings_id`, `printer_model`, `printer_notes`, `printer_settings_id`, `printer_structure`, `printer_technology`, `printer_variant`, `printhost_apikey`, `printhost_authorization_type`, `printhost_cafile`, `printhost_password`, `printhost_port`, `printhost_ssl_ignore_revoke`, `printhost_user`, `support_chamber_temp_control`, `support_cooling_filter`, `template_custom_gcode`, `thumbnails`, `upward_compatible_machine`, `use_relative_e_distances`, `volumetric_speed_coefficients`

**Лише Orca:** `activate_chamber_temp_control`, `bbl_calib_mark_logo`, `bbl_use_printhost`, `bed_exclude_volume_mode`, `bed_exclude_volumes`, `calib_flowrate_topinfill_special_order`, `chamber_minimal_temperature`, `default_bed_type`, `exclude_object_tolerance`, `flashforge_serial_number`, `gcode_comments`, `gcode_label_objects`, `gcode_skip_config_block`, `high_precision_gcode`, `notes`, `nozzle_hrc`, `nozzle_type`, `plugins`, `preferred_orientation`, `printer_agent`, `slicing_pipeline_plugin`, `support_multi_bed_types`, `thumbnails_format`, `time_cost`, `use_3mf`

**Лише Bambu Studio:** `process_notes`, `silent_mode`
