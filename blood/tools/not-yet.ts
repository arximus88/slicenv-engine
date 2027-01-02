// SPDX-License-Identifier: Apache-2.0
/// The tests in tools/tests that the engine in Blood does not pass yet, so that a new one counts from the start.
export const NOT_YET = [
  // It reads the preview, where lines of Blood have more plastic.
  "slice draws what the preview draws",
  // There two lines are almost on top of each other, as in OrcaSlicer.
  "slice draws one wide line in a long thin wall without any setting",
  // It irons slower where a layer has to cool.
  "slice irons at its own speed, and only what is closed",
];
