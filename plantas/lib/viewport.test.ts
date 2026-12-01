import { describe, expect, it } from "vitest";
import { fitView, MAX_SCALE, panBy, screenToImage, zoomAt } from "./viewport";

describe("fitView", () => {
  it("cabe na caixa e fica centrada", () => {
    const v = fitView(4000, 2000, 1000, 1000, 1);
    expect(v.scale).toBeCloseTo(0.25);
    expect(v.tx).toBeCloseTo(0);
    expect(v.ty).toBeCloseTo(250);
  });
});

describe("zoomAt", () => {
  it("mantém o ponto sob o cursor no mesmo sítio", () => {
    const v = { scale: 0.5, tx: 10, ty: 20 };
    const before = screenToImage(v, 300, 200);
    const z = zoomAt(v, 2, 300, 200, 0.1);
    const after = screenToImage(z, 300, 200);
    expect(z.scale).toBeCloseTo(1);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
  it("respeita os limites de zoom", () => {
    const v = { scale: 1, tx: 0, ty: 0 };
    expect(zoomAt(v, 1000, 0, 0, 0.2).scale).toBe(MAX_SCALE);
    expect(zoomAt(v, 0.001, 0, 0, 0.2).scale).toBe(0.2);
  });
});

describe("panBy", () => {
  it("desloca a vista", () => {
    expect(panBy({ scale: 1, tx: 5, ty: 5 }, 10, -3)).toEqual({ scale: 1, tx: 15, ty: 2 });
  });
});
