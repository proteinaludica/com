import { describe, expect, it } from "vitest";
import { budget, ceilingOf, DEFAULT_WORKS, openingsOf, perimeter, roomQty, type Work } from "./obra";
import type { Pt } from "./index";

const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
];

// quarto 4 × 3 m e casa de banho 2 × 3 m ao lado, parede de 10 cm (faces em x=4 e x=4,1)
const quarto = { id: "q", type: "quarto", pts: rect(0, 0, 4, 3) };
const wc = { id: "w", type: "wc", pts: rect(4.1, 0, 6.1, 3), ceiling_h: 2.4 };
const porta = { type: "porta", x: 4.05, y: 1.5, ori: "v" as const, w: 0.8 };
const janela = { type: "janela", x: 2, y: -0.1, ori: "h" as const, w: 1.2 };
const cama = { type: "movel", x: 2, y: 1.5, ori: "h" as const, w: 1.6 };

describe("obra: paredes, tetos e orçamento", () => {
  it("perímetro de um retângulo e de um L", () => {
    expect(perimeter(rect(0, 0, 4, 3))).toBeCloseTo(14);
    const L: Pt[] = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 3], [0, 3]];
    expect(perimeter(L)).toBeCloseTo(14);
  });

  it("aberturas contam nas divisões dos dois lados da parede", () => {
    const els = [porta, janela, cama];
    expect(openingsOf(quarto.pts, els)).toEqual([porta, janela]);
    expect(openingsOf(wc.pts, els)).toEqual([porta]);
  });

  it("pé direito: exceção da divisão ou do piso", () => {
    expect(ceilingOf({}, 2.6)).toBe(2.6);
    expect(ceilingOf({ ceiling_h: 2.4 }, 2.6)).toBe(2.4);
    expect(ceilingOf({}, null)).toBeNull();
  });

  it("área de paredes desconta portas e janelas", () => {
    const q = roomQty(quarto, [porta, janela], 2.6);
    // 14 × 2,6 = 36,4; porta 0,8 × 2,1 = 1,68; janela 1,2 × 1,2 = 1,44
    expect(q.walls).toBeCloseTo(33.28, 2);
    expect(q.floor).toBe(12);
    const w = roomQty(wc, [porta, janela], 2.6);
    // 10 × 2,4 = 24; porta 1,68
    expect(w.h).toBe(2.4);
    expect(w.walls).toBeCloseTo(22.32, 2);
  });

  it("sem pé direito não há área de paredes", () => {
    expect(roomQty(quarto, [], null).walls).toBeNull();
  });

  it("orçamento soma por trabalho e no total", () => {
    const qs = [roomQty(quarto, [porta, janela], 2.6), roomQty(wc, [porta, janela], 2.6)];
    const works: Work[] = [
      { id: "a", name: "Pintura de paredes", base: "paredes", price: 10, types: ["quarto"] },
      { id: "b", name: "Azulejo", base: "paredes", price: 30, types: ["wc"] },
      { id: "c", name: "Pavimento", base: "chao", price: 25, types: ["quarto", "wc"] },
    ];
    const b = budget(qs, works);
    expect(b.lines.map((l) => l.qty)).toEqual([33.28, 22.32, 18]);
    expect(b.lines.map((l) => l.total)).toEqual([332.8, 669.6, 450]);
    expect(b.total).toBeCloseTo(1452.4, 2);
  });

  it("avisa quando falta o pé direito num trabalho de paredes", () => {
    const b = budget([roomQty(quarto, [], null)], DEFAULT_WORKS);
    expect(b.lines.find((l) => l.id === "pint_paredes")?.missingH).toBe(true);
    expect(b.lines.find((l) => l.id === "pavimento")?.qty).toBe(12);
  });
});

import { fixturesOf, withApartDefaults, isApart } from "./obra";

describe("obra: roupeiros, canalização e eletricidade à parte", () => {
  const lib = [
    { id: "roupeiro_200", wardrobe: true },
    { id: "roupeiro", wardrobe: true },
    { id: "sanita", water: 1 },
    { id: "lavatorio_duplo", water: 2 },
    { id: "sofa3" },
  ];
  const els = [
    { type: "movel", sym: "roupeiro_200", w: 2 },
    { type: "movel", sym: "roupeiro", w: 0.6 },
    { type: "movel", sym: "sanita", w: 0.4 },
    { type: "movel", sym: "lavatorio_duplo", w: 1.2 },
    { type: "movel", sym: "sofa3", w: 2.2 },
    { type: "porta", w: 0.8 },
  ];

  it("conta metros de roupeiro e pontos de água das peças da planta", () => {
    expect(fixturesOf(els, lib)).toEqual({ wardrobeM: 2.6, waterPoints: 3 });
  });

  it("orçamento separa acabamentos e trabalhos à parte", () => {
    const qs = [roomQty(quarto, [], 2.6), roomQty(wc, [], 2.6)];
    const works: Work[] = [
      { id: "pav", name: "Pavimento", base: "chao", price: 20, types: ["quarto"] },
      { id: "r", name: "Roupeiros", base: "roupeiros", price: 500, types: [] },
      { id: "c", name: "Canalização", base: "agua", price: 150, types: [] },
      { id: "e", name: "Eletricidade", base: "area", price: 30, types: [] },
      { id: "v", name: "Licença", base: "verba", price: 250, types: [] },
    ];
    const b = budget(qs, works, { wardrobeM: 2.6, waterPoints: 3 });
    expect(b.lines.map((l) => l.qty)).toEqual([12, 2.6, 3, 18, 1]);
    expect(b.finishes).toBe(240);
    expect(b.apart).toBe(1300 + 450 + 540 + 250);
    expect(b.total).toBe(240 + 2540);
  });

  it("projetos antigos recebem roupeiros, canalização e eletricidade uma vez", () => {
    const old: Work[] = [{ id: "pav", name: "Pavimento", base: "chao", price: 20, types: ["quarto"] }];
    const w1 = withApartDefaults(old);
    expect(w1.filter((w) => isApart(w.base)).map((w) => w.id)).toEqual(["roupeiros", "canalizacao", "eletricidade"]);
    expect(withApartDefaults(w1)).toBe(w1);
  });

  it("os trabalhos de partida já trazem os três à parte", () => {
    expect(DEFAULT_WORKS.filter((w) => isApart(w.base))).toHaveLength(3);
  });
});
