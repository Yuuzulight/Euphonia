import { expect, test } from "vitest";
import { clipBand, hzToCents, logFraction, pushSample, rmsDb } from "./livePitch";

test("rmsDb of a full-scale constant is about 0", () =>
  expect(rmsDb(new Float32Array(1024).fill(1))).toBeCloseTo(0, 5));
test("rmsDb of all zeros is -100", () => expect(rmsDb(new Float32Array(1024))).toBe(-100));
test("rmsDb of an empty array is -100", () => expect(rmsDb(new Float32Array(0))).toBe(-100));
test("rmsDb of half amplitude is about -6.02", () =>
  expect(rmsDb(new Float32Array(1024).fill(0.5))).toBeCloseTo(-6.02, 2));

test("same pitch is 0 cents", () => expect(hzToCents(440, 440)).toBe(0));
test("a semitone up is about 100 cents", () =>
  expect(Math.abs(hzToCents(466.16, 440) - 100)).toBeLessThan(0.5));
test("non-positive or non-finite input gives 0, not NaN", () => {
  expect(hzToCents(0, 440)).toBe(0);
  expect(hzToCents(-5, 440)).toBe(0);
  expect(hzToCents(NaN, 440)).toBe(0);
  expect(hzToCents(440, 0)).toBe(0);
});

test("logFraction is 0 at lo, 1 at hi", () => {
  expect(logFraction(100, 100, 1100)).toBeCloseTo(0);
  expect(logFraction(1100, 100, 1100)).toBeCloseTo(1);
});
test("clipBand clips to the range and drops bands fully outside", () => {
  expect(clipBand(165, 260, 100, 1100)).toEqual([165, 260]);
  expect(clipBand(50, 145, 100, 1100)).toEqual([100, 145]);
  expect(clipBand(1200, 1400, 100, 1100)).toBeNull();
  expect(clipBand(10, 60, 80, 400)).toBeNull();
});
test("pushSample appends one sample, shifts the rest, null becomes a gap", () => {
  const b = new Float32Array([1, 2, 3]);
  pushSample(b, 4);
  expect(Array.from(b)).toEqual([2, 3, 4]);
  pushSample(b, null);
  expect(Number.isNaN(b[2])).toBe(true);
  expect(b[1]).toBe(4);
});
