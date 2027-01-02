// SPDX-License-Identifier: AGPL-3.0-or-later
/// The tests in tools/tests that the engine in Blood does not pass yet, so that a new one counts from the start.
export const NOT_YET = [
  // It reads the preview, where lines of Blood have more plastic.
  "slice draws what the preview draws",
  // There two lines are almost on top of each other, as in OrcaSlicer.
  "slice draws one wide line in a long thin wall without any setting",
  // It irons slower where a layer has to cool.
  "slice irons at its own speed, and only what is closed",
  // It has no fuzzy skin.
  "slice makes the walls rough",
  "slice makes only the walls rough that are asked for",
  "slice makes waves and bumps that go on from layer to layer",
  "slice keeps rough walls apart in a thin place",
  "slice keeps the corners of rough walls, and parts apart",
  "slice says what it does not know of fuzzy skin",
  // It has no vase mode.
  "slice prints a vase in one go",
  "slice does not stop a vase when the layer changes",
  "slice makes a smooth vase without a step to the side",
  "slice fills what is inside a vase only at the bottom",
  "slice refuses what is no vase",
  // It has no ears at corners.
  "slice brim only at sharp corners",
];
