import { describe, expect, it } from "vitest";
import { bestScale, drawArea, fitA4, mmPerMeter, scaleBarMeters, scaleOptions } from "./paper";
import { planBounds, planSvg } from "../planSvg";
import type { TraceData } from "../trace";

describe("folha e escala", () => {
  it("mm por metro", () => {
    expect(mmPerMeter(100)).toBe(10);
    expect(mmPerMeter(50)).toBe(20);
  });

  it("área útil da A4 horizontal", () => {
    const a = drawArea("l");
    expect(a.pageW).toBe(297);
    expect(a.drawW).toBeGreaterThan(260);
    expect(a.drawH).toBeGreaterThan(150);
  });

  it("um apartamento de 23 × 13 m cabe a 1:100 mas não a 1:50", () => {
    const o = scaleOptions(23, 13);
    expect(o.find((f) => f.scale === 50)?.fits).toBe(false);
    expect(o.find((f) => f.scale === 100)?.fits).toBe(true);
    expect(o.some((f) => f.scale === 200)).toBe(false);
    expect(bestScale(23, 13)).toBe(100);
  });

  it("um T1 de 9 × 7 m cabe a 1:50", () => {
    expect(fitA4(9, 7, 50).fits).toBe(true);
    expect(bestScale(9, 7)).toBe(50);
  });

  it("uma planta comprida e estreita usa a folha na vertical", () => {
    const f = fitA4(8, 12, 50);
    expect(f.fits).toBe(true);
    expect(f.orientation).toBe("p");
  });

  it("se nem a 1:100 couber, oferece 1:200", () => {
    const o = scaleOptions(40, 20);
    expect(o.find((f) => f.scale === 100)?.fits).toBe(false);
    expect(o.find((f) => f.scale === 200)?.fits).toBe(true);
  });

  it("barra de escala com comprimento redondo", () => {
    expect(scaleBarMeters(100)).toBe(5);
    expect(scaleBarMeters(50)).toBe(2);
  });
});

describe("desenho limpo (SVG)", () => {
  const d: TraceData = {
    rooms: [
      { id: "a", name: "Sala", type: "sala", pts: [[0, 0], [5, 0], [5, 4], [0, 4]] },
      { id: "b", name: "Varanda", type: "ext", pts: [[5.2, 0], [7, 0], [7, 4], [5.2, 4]] },
    ],
    els: [
      { id: "p", type: "porta", label: "Porta", x: 2, y: 4.1, ori: "h", w: 0.8 },
      { id: "m", type: "movel", sym: "sofa3", label: "Sofá", x: 2.5, y: 1, ori: "h", w: 2.2, d: 0.9, rot: 0 },
    ],
  };

  it("limites incluem divisões e elementos", () => {
    const b = planBounds(d);
    expect(b.x0).toBe(0);
    expect(b.x1).toBe(7);
    expect(b.y1).toBeGreaterThanOrEqual(4.2);
  });

  it("à escala 1:100 o desenho mede 10 mm por metro", () => {
    const p = planSvg(d, { k: 10, cotas: false });
    expect(p.w).toBeCloseTo(1 + 70 + 1, 5);
  });

  it("mostra nome, área com vírgula, medidas e cota geral", () => {
    const p = planSvg(d, { k: 10 });
    expect(p.svg).toContain("Sala");
    expect(p.svg).toContain("20,00 m²");
    expect(p.svg).toContain("5,00 × 4,00");
    expect(p.svg).toContain("7,00 m");
  });

  it("os móveis podem ficar de fora", () => {
    expect(planSvg(d, { furniture: true }).svg).toContain("Sofá");
    expect(planSvg(d, { furniture: false }).svg).not.toContain("Sofá");
  });

  it("escapa texto com caracteres especiais", () => {
    const x: TraceData = { rooms: [{ id: "z", name: "Sala & <cozinha>", type: "sala", pts: [[0, 0], [9, 0], [9, 6], [0, 6]] }], els: [] };
    expect(planSvg(x).svg).toContain("Sala &amp; &lt;cozinha&gt;");
  });
});
