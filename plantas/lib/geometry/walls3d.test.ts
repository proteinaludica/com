import { describe, expect, it } from "vitest";
import { buildWalls, buildGlass, canWalk, roomAt, EXT_WALL_3D, SILL_H } from "./walls3d";
import type { Pt } from "./index";

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// duas divisões com parede de 10 cm (x = 4 a 4,1) e uma porta de 0,80 m nessa parede
const a = { id: "a", pts: rect(0, 0, 4, 3) };
const b = { id: "b", pts: rect(4.1, 0, 7, 3) };
const porta = { type: "porta", x: 4.05, y: 1.5, ori: "v" as const, w: 0.8 };
const janela = { type: "janela", x: 2, y: -0.1, ori: "h" as const, w: 1.2 };

describe("vista 3D: paredes a partir da planta", () => {
  const walls = buildWalls([a, b], [porta, janela], 2.6);

  it("a parede entre as duas divisões fecha com duas peles de 5 cm", () => {
    const skins = walls.filter((w) => w.o === "v" && w.cx > 3.9 && w.cx < 4.2 && w.z0 === 0);
    expect(skins.length).toBeGreaterThanOrEqual(2);
    for (const s of skins) expect(s.t).toBeCloseTo(0.05);
  });

  it("paredes exteriores com 20 cm, para fora da divisão", () => {
    const left = walls.find((w) => w.o === "v" && w.cx < 0)!;
    expect(left.t).toBeCloseTo(EXT_WALL_3D);
    expect(left.cx).toBeCloseTo(-EXT_WALL_3D / 2);
  });

  it("a porta abre a parede até 2,10 m e deixa padieira por cima", () => {
    const lintel = walls.find((w) => w.o === "v" && Math.abs(w.cx - 4.025) < 0.01 && w.z0 > 2)!;
    expect(lintel.z0).toBeCloseTo(2.1);
    expect(lintel.z1).toBeCloseTo(2.6);
    expect(lintel.len).toBeCloseTo(0.8);
  });

  it("a janela deixa parapeito e padieira", () => {
    const top = walls.filter((w) => w.o === "h" && w.cy < 0 && Math.abs(w.cx - 2) < 0.01);
    expect(top.map((w) => [w.z0, w.z1].map((z) => Math.round(z * 100) / 100)).sort()).toEqual([
      [0, SILL_H],
      [SILL_H + 1.2, 2.6],
    ]);
  });

  it("vidros nas janelas", () => {
    expect(buildGlass([porta, janela])).toEqual([{ o: "h", cx: 2, cy: -0.1, len: 1.2, z0: SILL_H, z1: SILL_H + 1.2 }]);
  });

  it("anda pela porta mas não atravessa paredes nem janelas", () => {
    const rooms = [a, b];
    expect(canWalk([2, 1.5], [5.5, 1.5], walls, rooms)).toBe(true); // pela porta
    expect(canWalk([2, 0.5], [5.5, 0.5], walls, rooms)).toBe(false); // parede
    expect(canWalk([2, 1], [2, -1], walls, rooms)).toBe(false); // fora do imóvel, pela janela
    expect(canWalk([1, 1], [3, 2.5], walls, rooms)).toBe(true); // dentro da mesma divisão
  });

  it("encontra a divisão de um ponto", () => {
    expect(roomAt([5, 1], [a, b])?.id).toBe("b");
    expect(roomAt([4.05, 1], [a, b])).toBeNull();
  });
});
