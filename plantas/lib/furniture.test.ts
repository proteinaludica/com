import { describe, expect, it } from "vitest";
import { FURNITURE, drawSym } from "./trace";

describe("biblioteca de móveis e equipamento", () => {
  it("ids únicos", () => {
    expect(new Set(FURNITURE.map((f) => f.id)).size).toBe(FURNITURE.length);
  });
  it("cada desenho reutilizado existe e não aponta para outro reutilizado", () => {
    for (const f of FURNITURE.filter((p) => p.draw)) {
      const base = FURNITURE.find((p) => p.id === f.draw);
      expect(base, f.id).toBeTruthy();
      expect(base!.draw, f.id).toBeUndefined();
    }
    expect(drawSym("duche_120")).toBe("duche");
    expect(drawSym("sofa3")).toBe("sofa3");
  });
  it("tem equipamento sanitário, cozinha e roupeiros", () => {
    const groups = new Set(FURNITURE.map((f) => f.group));
    for (const g of ["Casa de banho", "Cozinha", "Roupeiros"]) expect(groups.has(g)).toBe(true);
  });
});
