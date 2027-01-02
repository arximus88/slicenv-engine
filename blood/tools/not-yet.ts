// SPDX-License-Identifier: Apache-2.0
/// The tests in tools/tests that the engine in Blood does not pass yet, so that a new one counts from the start.
export const NOT_YET = [
  // It reads the preview, where lines of Blood have more plastic.
  "slice draws what the preview draws",
  // Where a place is now and then just over 1.5 lines wide, it goes from one line to two and back.
  "slice does not part a line for a moment",
  // It gives such a shelf a support.
  "slice draws a shelf in the air with arcs",
  // There they are as fast as the others.
  "slice slows down lines inside that go over nothing",
  "slice holds no bridge that is short enough",
];
