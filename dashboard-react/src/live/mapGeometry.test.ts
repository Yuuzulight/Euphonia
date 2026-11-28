import { describe, expect, it } from "vitest";
import { spreadLabels, zoneBands, clampDot, clampLabelY, gridLines, regionRects, trailStyle, inGoal, mapPoint, overCap, tracePoints, canvasLabelsFit } from "./mapGeometry";

describe("mapPoint", () => {
  const r: [number, number] = [100, 400];
  it("low-left corner is bottom-left", () => {
    const p = mapPoint(100, 0, r, 200, 100);
    expect(p.px).toBeCloseTo(0);
    expect(p.py).toBeCloseTo(100);
  });
  it("high-right corner is top-right", () => {
    const p = mapPoint(400, 1, r, 200, 100);
    expect(p.px).toBeCloseTo(200);
    expect(p.py).toBeCloseTo(0);
  });
  it("geometric mean sits mid-height (log scale)", () => {
    expect(mapPoint(200, 0.5, r, 200, 100).py).toBeCloseTo(50);
  });
  it("clamps out-of-range values", () => {
    const p = mapPoint(5000, 2, r, 200, 100);
    expect(p).toEqual({ px: 200, py: 0 });
    expect(mapPoint(1, -1, r, 200, 100)).toEqual({ px: 0, py: 100 });
  });
});

describe("inGoal / overCap", () => {
  it("no goal is true", () => expect(inGoal(150, 0.5, undefined)).toBe(true));
  it("inside is true", () =>
    expect(inGoal(200, 0.6, { pitchBand: [180, 250], xBand: [0.5, 1] })).toBe(true));
  it("below band is false", () => expect(inGoal(150, 0.6, { pitchBand: [180, 250] })).toBe(false));
  it("capHz exceeded is false", () => expect(inGoal(300, 0.5, { capHz: 250 })).toBe(false));
  it("null hz is false", () => expect(inGoal(null, 0.5, { pitchBand: [180, 250] })).toBe(false));
  it("overCap", () => {
    expect(overCap(300, { capHz: 250 })).toBe(true);
    expect(overCap(200, { capHz: 250 })).toBe(false);
    expect(overCap(null, { capHz: 250 })).toBe(false);
    expect(overCap(300, undefined)).toBe(false);
  });
});

describe("tracePoints", () => {
  it("maps samples to x across the width and log y, NaN becomes a gap", () => {
    const buf = new Float32Array([100, NaN, 400]);
    const p = tracePoints(buf, [100, 400], 200, 100);
    expect(p[0]).toEqual({ x: 0, y: 100 });
    expect(p[1]).toBeNull();
    expect(p[2]).toEqual({ x: 200, y: 0 });
  });
  it("clamps out-of-range pitch to the canvas", () => {
    const p = tracePoints(new Float32Array([50, 800]), [100, 400], 10, 10);
    expect(p[0]!.y).toBe(10);
    expect(p[1]!.y).toBe(0);
  });
});

describe("clampLabelY", () => {
  it("leaves a label that already fits", () => {
    expect(clampLabelY(100, 14, 200, 12)).toBe(100);
  });
  it("clamps to the top and bottom insets", () => {
    expect(clampLabelY(5, 14, 200, 12)).toBe(26);
    expect(clampLabelY(300, 14, 200, 12)).toBe(188);
  });
  it("draws below the line when the line is too near the top", () => {
    expect(clampLabelY(10 - 3, 14, 200, 12, 10)).toBe(27);
  });
  it("keeps a high line's label above it", () => {
    expect(clampLabelY(97, 14, 200, 12, 100)).toBe(97);
  });
});

describe("clampDot", () => {
  it("inside is untouched", () => expect(clampDot(100, 50, 9, 200, 100)).toEqual({ px: 100, py: 50, clampedX: 0 }));
  it("left edge insets by the radius", () => expect(clampDot(0, 50, 9, 200, 100)).toEqual({ px: 9, py: 50, clampedX: -1 }));
  it("right edge insets by the radius", () => expect(clampDot(200, 0, 9, 200, 100)).toEqual({ px: 191, py: 9, clampedX: 1 }));
  it("bottom edge insets vertically without flagging x", () => expect(clampDot(100, 100, 9, 200, 100)).toEqual({ px: 100, py: 91, clampedX: 0 }));
});

describe("template helpers", () => {
  it("grid has 10 columns and 8 rows of interior lines", () => {
    const g = gridLines(100, 80, 10, 8);
    expect(g.vertical).toHaveLength(9);
    expect(g.horizontal).toHaveLength(7);
    expect(g.vertical[0]).toBeCloseTo(10);
    expect(g.horizontal[6]).toBeCloseTo(70);
  });
  it("trail fades and grows toward the newest point", () => {
    const a = trailStyle(0, 38);
    const b = trailStyle(37, 38);
    expect(b.alpha).toBeGreaterThan(a.alpha);
    expect(b.radius).toBeGreaterThan(a.radius);
    expect(b.alpha).toBeLessThanOrEqual(0.5);
  });
  it("regions sit upper-left and lower-right inside the plot", () => {
    const r = regionRects(200, 100);
    expect(r.upperLeft.x).toBeGreaterThanOrEqual(0);
    expect(r.upperLeft.y + r.upperLeft.h).toBeLessThan(50);
    expect(r.lowerRight.x).toBeGreaterThan(100);
    expect(r.lowerRight.x + r.lowerRight.w).toBeLessThanOrEqual(200);
    expect(r.lowerRight.y).toBeGreaterThan(50);
    expect(r.lowerRight.y + r.lowerRight.h).toBeLessThanOrEqual(100);
  });
});

describe("zoneBands", () => {
  const Z = [
    { from: 100, to: 145 },
    { from: 145, to: 165 },
    { from: 165, to: 260 },
  ];
  it("returns bands top to bottom in descending pitch, inside the plot", () => {
    const b = zoneBands(Z, [80, 400], 300);
    expect(b).toHaveLength(3);
    for (const r of b) {
      expect(r.y0).toBeGreaterThanOrEqual(0);
      expect(r.y1).toBeLessThanOrEqual(300);
      expect(r.y0).toBeLessThan(r.y1);
    }
    expect(b[2].cy).toBeLessThan(b[1].cy);
    expect(b[1].cy).toBeLessThan(b[0].cy);
  });
  it("edges are soft; a band cut by the range has no soft edge there", () => {
    const b = zoneBands(Z, [120, 400], 300);
    expect(b[0].fadeBottom).toBe(0); // 100 Hz is below the visible range
    expect(b[0].fadeTop).toBeGreaterThan(0);
  });
  it("drops zones outside the range", () => {
    expect(zoneBands(Z, [300, 400], 300)).toEqual([]);
  });
  it("uses the visible part for the centre", () => {
    const b = zoneBands([{ from: 100, to: 800 }], [100, 400], 100);
    expect(b[0].y0).toBeCloseTo(0);
    expect(b[0].y1).toBeCloseTo(100);
    expect(b[0].cy).toBeCloseTo(50);
  });
});

describe("spreadLabels", () => {
  it("never clips and never overlaps, even for crowded or edge bands", () => {
    for (const cys of [[5, 8, 12], [100, 101, 102], [290, 295, 299], [50, 150, 250]]) {
      const b = spreadLabels(cys, 14, 300, 12);
      b.forEach((v) => {
        expect(v - 14).toBeGreaterThanOrEqual(12);
        expect(v).toBeLessThanOrEqual(288);
      });
      for (let i = 1; i < b.length; i++) expect(b[i] - b[i - 1]).toBeGreaterThanOrEqual(14);
    }
  });
  it("leaves well-spaced labels centred", () => {
    expect(spreadLabels([50, 150, 250], 14, 300, 12)).toEqual([57, 157, 257]);
  });
});

describe("canvasLabelsFit", () => {
  it("draws on-canvas band and region labels only from 520 css px", () => {
    expect(canvasLabelsFit(390)).toBe(false);
    expect(canvasLabelsFit(519)).toBe(false);
    expect(canvasLabelsFit(520)).toBe(true);
    expect(canvasLabelsFit(820)).toBe(true);
  });
  it("treats an unmeasured canvas as wide", () => {
    expect(canvasLabelsFit(0)).toBe(true);
  });
});
