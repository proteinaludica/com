import { describe, expect, it } from "vitest";
import {
  furnitureInside,
  doorLeaves,
  areaDiff,
  bbox,
  moveEdgeTo,
  polygonArea,
  rectFromCorners,
  rescalePts,
  scaleFromMeasures,
  snap,
  splitOrthogonal,
  unionOrthogonal,
  type Pt,
} from ".";

describe("polygonArea", () => {
  it("retângulo 4 × 3 = 12 m²", () => {
    expect(polygonArea(rectFromCorners([0, 0], [4, 3]))).toBeCloseTo(12);
  });
  it("polígono em L", () => {
    const L: Pt[] = [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 2],
      [2, 5],
      [0, 5],
    ];
    expect(polygonArea(L)).toBeCloseTo(4 * 2 + 2 * 3);
  });
});

describe("snap", () => {
  it("arredonda a 5 cm", () => {
    expect(snap(4.962)).toBe(4.95);
    expect(snap(4.976)).toBe(5);
    expect(snap(4.962, 0.01)).toBe(4.96);
  });
});

describe("moveEdgeTo", () => {
  it("mover a parede direita de um retângulo muda a área", () => {
    const r = rectFromCorners([0, 0], [4, 3]);
    const m = moveEdgeTo(r, 1, 5); // aresta 1 = lado direito (vertical)
    expect(polygonArea(m)).toBeCloseTo(15);
    expect(bbox(m).x1).toBe(5);
  });
  it("mover uma parede partilhada mantém as duas divisões encostadas", () => {
    const a = rectFromCorners([0, 0], [3, 3]);
    const b = rectFromCorners([3, 0], [6, 3]);
    const a2 = moveEdgeTo(a, 1, 3.5);
    const b2 = moveEdgeTo(b, 3, 3.5); // lado esquerdo de b
    expect(bbox(a2).x1).toBe(bbox(b2).x0);
    expect(polygonArea(a2) + polygonArea(b2)).toBeCloseTo(18);
  });
});

describe("unionOrthogonal", () => {
  it("junta dois retângulos encostados num L", () => {
    const a = rectFromCorners([0, 0], [4, 2]);
    const b = rectFromCorners([0, 2], [2, 5]);
    const u = unionOrthogonal(a, b)!;
    expect(u).not.toBeNull();
    expect(u.length).toBe(6);
    expect(polygonArea(u)).toBeCloseTo(14);
  });
  it("junta dois retângulos lado a lado num retângulo maior", () => {
    const u = unionOrthogonal(rectFromCorners([0, 0], [3, 3]), rectFromCorners([3, 0], [5, 3]))!;
    expect(u.length).toBe(4);
    expect(polygonArea(u)).toBeCloseTo(15);
  });
  it("sobreposição não conta a área duas vezes", () => {
    const u = unionOrthogonal(rectFromCorners([0, 0], [3, 3]), rectFromCorners([2, 0], [5, 3]))!;
    expect(polygonArea(u)).toBeCloseTo(15);
  });
  it("recusa divisões afastadas", () => {
    expect(unionOrthogonal(rectFromCorners([0, 0], [1, 1]), rectFromCorners([3, 3], [4, 4]))).toBeNull();
  });
});

describe("splitOrthogonal", () => {
  it("divide um retângulo ao meio", () => {
    const [a, b] = splitOrthogonal(rectFromCorners([0, 0], [4, 3]), "x", 1.5)!;
    expect(polygonArea(a)).toBeCloseTo(4.5);
    expect(polygonArea(b)).toBeCloseTo(7.5);
  });
  it("dividir e juntar devolve a mesma área", () => {
    const L: Pt[] = [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 2],
      [2, 5],
      [0, 5],
    ];
    const [a, b] = splitOrthogonal(L, "y", 2)!;
    expect(polygonArea(a) + polygonArea(b)).toBeCloseTo(polygonArea(L));
    expect(polygonArea(unionOrthogonal(a, b)!)).toBeCloseTo(polygonArea(L));
  });
});

describe("scaleFromMeasures", () => {
  it("1 medida horizontal dá a mesma escala nos dois eixos", () => {
    const s = scaleFromMeasures([{ a: [100, 200], b: [279, 202], meters: 4.96 }])!;
    expect(s.sx).toBeCloseTo(179 / 4.96);
    expect(s.sy).toBeCloseTo(s.sx);
  });
  it("2 medidas dão escalas X e Y diferentes (planta deformada)", () => {
    const s = scaleFromMeasures([
      { a: [0, 0], b: [400, 0], meters: 8 },
      { a: [0, 0], b: [0, 450], meters: 8 },
    ])!;
    expect(s.sx).toBeCloseTo(50);
    expect(s.sy).toBeCloseTo(56.25);
  });
  it("medida diagonal usa o comprimento total", () => {
    const s = scaleFromMeasures([{ a: [0, 0], b: [300, 400], meters: 10 }])!;
    expect(s.sx).toBeCloseTo(50);
  });
  it("sem medidas válidas devolve null", () => {
    expect(scaleFromMeasures([{ a: [0, 0], b: [0, 0], meters: 3 }])).toBeNull();
  });
});

describe("areaDiff e rescale", () => {
  it("assinala diferenças acima de 3 %", () => {
    expect(Math.abs(areaDiff(14.27, 16.45))).toBeGreaterThan(0.03);
    expect(Math.abs(areaDiff(16.3, 16.45))).toBeLessThan(0.03);
  });
  it("reescalar mantém os mesmos píxeis", () => {
    const pts: Pt[] = [[2, 3]];
    const r = rescalePts(pts, { sx: 50, sy: 50 }, { sx: 40, sy: 60 });
    expect(r[0][0] * 40).toBeCloseTo(100);
    expect(r[0][1] * 60).toBeCloseTo(150);
  });
});

import { compareRooms, linkedEdges, moveLinked, shiftIfOnWall, snapBoxToWalls } from ".";

describe("paredes ligadas", () => {
  const rooms = [
    { id: "a", pts: rectFromCorners([0, 0], [3, 3]) },
    { id: "b", pts: rectFromCorners([3.15, 0], [6, 3]) }, // parede de 15 cm entre a e b
    { id: "c", pts: rectFromCorners([0, 3.15], [6, 5]) },
  ];
  it("encontra a aresta da divisão vizinha a menos de 45 cm", () => {
    const l = linkedEdges(rooms, { roomId: "a", edge: 1 });
    expect(l).toEqual([{ roomId: "b", edge: 3 }]);
  });
  it("mover a parede partilhada move as duas faces e mantém a espessura", () => {
    const l = linkedEdges(rooms, { roomId: "a", edge: 1 });
    const m = moveLinked(rooms, { roomId: "a", edge: 1 }, 3.5, l);
    expect(bbox(m[0].pts).x1).toBeCloseTo(3.5);
    expect(bbox(m[1].pts).x0).toBeCloseTo(3.65);
    expect(polygonArea(m[0].pts) + polygonArea(m[1].pts)).toBeCloseTo(9 + 8.55 + 0 - 0, 1);
  });
  it("não liga paredes que mal se sobrepõem", () => {
    const r2 = [rooms[0], { id: "d", pts: rectFromCorners([3.15, 2.5], [6, 6]) }];
    expect(linkedEdges(r2, { roomId: "a", edge: 1 })).toEqual([]);
  });
  it("a porta na parede acompanha a parede", () => {
    const wall = { o: "v" as const, c: 3, lo: 0, hi: 3 };
    expect(shiftIfOnWall([3.07, 1.5], wall, 0.5)).toEqual([3.57, 1.5]);
    expect(shiftIfOnWall([1, 1], wall, 0.5)).toEqual([1, 1]);
  });
});

describe("encaixe de móveis", () => {
  const rooms = [{ id: "a", pts: rectFromCorners([0, 0], [4, 3]) }];
  it("encosta à parede mais próxima", () => {
    // cama 1,6 × 2 com o lado esquerdo a 10 cm da parede x=0
    expect(snapBoxToWalls(0.9, 1.5, 1.6, 2, rooms)).toEqual([0.8, 1.5]);
  });
  it("não mexe se estiver longe das paredes", () => {
    expect(snapBoxToWalls(2, 1.5, 1, 1, rooms)).toEqual([2, 1.5]);
  });
});

describe("antes → agora", () => {
  it("assinala divisões alteradas, novas e removidas", () => {
    const before = [
      { id: "a", name: "Sala", pts: rectFromCorners([0, 0], [4, 4]) },
      { id: "b", name: "WC", pts: rectFromCorners([4, 0], [6, 2]) },
    ];
    const now = [
      { id: "a", name: "Sala", pts: rectFromCorners([0, 0], [5, 4]) },
      { id: "c", name: "Closet", pts: rectFromCorners([4, 2], [6, 4]) },
    ];
    const c = compareRooms(before, now);
    expect(c.find((x) => x.id === "a")).toMatchObject({ before: 16, now: 20, changed: true });
    expect(c.find((x) => x.id === "c")).toMatchObject({ before: null, changed: true });
    expect(c.find((x) => x.id === "b")).toMatchObject({ now: null, changed: true });
  });
});


describe("portas de batente", () => {
  it("porta numa parede horizontal, dobradiça à esquerda, abre para baixo", () => {
    const [l] = doorLeaves({ x: 5, y: 2, ori: "h", w: 0.8 }, 1, "start");
    expect(l.hinge).toEqual([4.6, 2]);
    expect(l.tip[0]).toBeCloseTo(4.6);
    expect(l.tip[1]).toBeCloseTo(2.8);
    expect(l.jamb[0]).toBeCloseTo(5.4);
    expect(l.r).toBeCloseTo(0.8);
    expect(l.sweep).toBe(0);
  });
  it("trocar o lado ou a dobradiça muda a folha", () => {
    const [up] = doorLeaves({ x: 5, y: 2, ori: "h", w: 0.8 }, -1, "start");
    expect(up.tip[1]).toBeCloseTo(1.2);
    expect(up.sweep).toBe(1);
    const [end] = doorLeaves({ x: 5, y: 2, ori: "h", w: 0.8 }, 1, "end");
    expect(end.hinge[0]).toBeCloseTo(5.4);
    expect(end.jamb[0]).toBeCloseTo(4.6);
  });
  it("parede vertical: abre para a direita", () => {
    const [l] = doorLeaves({ x: 3, y: 4, ori: "v", w: 1 }, 1, "start");
    expect(l.hinge).toEqual([3, 3.5]);
    expect(l.tip[0]).toBeCloseTo(4);
    expect(l.jamb[1]).toBeCloseTo(4.5);
  });
  it("porta dupla: duas folhas de meia largura que fecham ao centro", () => {
    const ls = doorLeaves({ x: 5, y: 2, ori: "h", w: 1.2 }, 1, "start", 2);
    expect(ls).toHaveLength(2);
    expect(ls[0].r).toBeCloseTo(0.6);
    expect(ls[0].jamb).toEqual([5, 2]);
    expect(ls[1].hinge[0]).toBeCloseTo(5.6);
    expect(ls[0].sweep).not.toBe(ls[1].sweep);
  });
});

import { nearestWall, snapOpeningToWall } from ".";

describe("encaixe de portas e janelas na parede", () => {
  // duas divisões lado a lado com parede de 10 cm entre elas (faces em x=4 e x=4,1)
  const a = { id: "a", pts: [[0, 0], [4, 0], [4, 3], [0, 3]] as [number, number][] };
  const b = { id: "b", pts: [[4.1, 0], [8, 0], [8, 3], [4.1, 3]] as [number, number][] };
  const rooms = [a, b];

  it("parede interior: fica a meio das duas faces e vertical", () => {
    expect(nearestWall([3.9, 1.5], rooms)).toEqual({ o: "v", c: 4.05 });
  });

  it("parede exterior: fica 10 cm para fora da face", () => {
    expect(nearestWall([2, 0.2], rooms)).toEqual({ o: "h", c: -0.1 });
    expect(nearestWall([2, 2.9], rooms)).toEqual({ o: "h", c: 3.1 });
  });

  it("longe de paredes: não encaixa", () => {
    expect(nearestWall([2, 1.5], rooms)).toBeNull();
  });

  it("só procura na direção pedida", () => {
    expect(nearestWall([3.9, 0.2], rooms, "h")).toEqual({ o: "h", c: -0.1 });
    expect(nearestWall([3.9, 0.2], rooms, "v")).toEqual({ o: "v", c: 4.05 });
  });

  it("rodar 90° uma porta junto a uma parede vertical passa-a para essa parede", () => {
    const porta = { id: "p", x: 3.8, y: 1.5, ori: "h" as const, w: 0.8 };
    const r = snapOpeningToWall({ ...porta, ori: "v" as const }, rooms, "v");
    expect(r).toMatchObject({ ori: "v", x: 4.05, y: 1.5 });
  });

  it("sem parede perto, fica onde estava", () => {
    const porta = { id: "p", x: 2, y: 1.5, ori: "h" as const, w: 0.8 };
    expect(snapOpeningToWall(porta, rooms)).toBe(porta);
  });
});

import { splitWithWall, translatePts, NEW_WALL } from ".";

describe("acrescentar parede e mover/copiar divisão", () => {
  const r: [number, number][] = [[0, 0], [4, 0], [4, 3], [0, 3]];

  it("parede vertical a meio deixa 10 cm entre as duas partes", () => {
    const [a, b] = splitWithWall(r, "x", 2)!;
    expect(polygonArea(a)).toBeCloseTo(1.95 * 3, 6);
    expect(polygonArea(b)).toBeCloseTo(1.95 * 3, 6);
    expect(polygonArea(a) + polygonArea(b)).toBeCloseTo(12 - NEW_WALL * 3, 6);
  });

  it("parede horizontal numa divisão em L", () => {
    const L: [number, number][] = [[0, 0], [4, 0], [4, 2], [2, 2], [2, 3], [0, 3]];
    const parts = splitWithWall(L, "y", 1)!;
    expect(polygonArea(parts[0]) + polygonArea(parts[1])).toBeCloseTo(polygonArea(L) - 4 * NEW_WALL, 6);
  });

  it("parede encostada a uma face não cabe", () => {
    expect(splitWithWall(r, "x", 0.02)).toBeNull();
  });

  it("mover/copiar mantém a forma e a área", () => {
    const m = translatePts(r, 0.5, -1);
    expect(m[0]).toEqual([0.5, -1]);
    expect(polygonArea(m)).toBeCloseTo(12);
  });
});

import { wallBetween, joinAcrossWall } from ".";

describe("juntar divisões tirando a parede", () => {
  const a: [number, number][] = [[0, 0], [2, 0], [2, 3], [0, 3]];
  const b: [number, number][] = [[2.1, 0], [4, 0], [4, 3], [2.1, 3]];
  const longe: [number, number][] = [[3, 5], [4, 5], [4, 6], [3, 6]];

  it("encontra a parede de 10 cm entre duas divisões", () => {
    const w = wallBetween(a, b)!;
    expect(w.o).toBe("v");
    expect(w.gap).toBeCloseTo(0.1);
    expect(polygonArea(w.rect)).toBeCloseTo(0.3);
  });

  it("junta e a área inclui o chão da parede tirada", () => {
    const u = joinAcrossWall(a, b)!;
    expect(polygonArea(u)).toBeCloseTo(6 + 5.7 + 0.3);
    expect(u).toHaveLength(4);
  });

  it("divisão encostada em L junta-se", () => {
    const c: [number, number][] = [[2.1, 0], [4, 0], [4, 1.5], [2.1, 1.5]];
    const u = joinAcrossWall(a, c)!;
    expect(polygonArea(u)).toBeCloseTo(6 + 1.9 * 1.5 + 0.1 * 1.5);
    expect(u).toHaveLength(6);
  });

  it("divisões afastadas não se juntam", () => {
    expect(wallBetween(a, longe)).toBeNull();
    expect(joinAcrossWall(a, longe)).toBeNull();
  });
});

import { linkedEdges as linkedEdges2 } from ".";

describe("paredes ligadas: só a divisão do outro lado acompanha", () => {
  const suite = { id: "s", pts: [[0, 0], [5, 0], [5, 4], [0, 4]] as [number, number][] };
  const dentro = { id: "d", pts: [[1, 2.5], [3, 2.5], [3, 4], [1, 4]] as [number, number][] }; // encostada à parede de baixo, por dentro
  const vizinha = { id: "v", pts: [[0, 4.1], [5, 4.1], [5, 7], [0, 7]] as [number, number][] }; // do outro lado da parede
  const rooms = [suite, dentro, vizinha];
  // aresta de baixo da suite: (5,4)->(0,4) é a aresta 2
  it("a divisão desenhada dentro não acompanha", () => {
    const links = linkedEdges2(rooms, { roomId: "s", edge: 2 });
    expect(links.map((l) => l.roomId)).toEqual(["v"]);
  });
  it("mexer a divisão de dentro não arrasta a suite", () => {
    const links = linkedEdges2(rooms, { roomId: "d", edge: 2 });
    expect(links.map((l) => l.roomId)).not.toContain("s");
  });
});

describe("furnitureInside", () => {
  it("devolve só os móveis com o centro dentro da divisão", () => {
    const sq: [number, number][] = [[0, 0], [3, 0], [3, 3], [0, 3]];
    const els = [
      { id: "a", type: "movel", x: 1, y: 1 },
      { id: "b", type: "movel", x: 4, y: 1 },
      { id: "c", type: "porta", x: 1.5, y: 0 },
    ];
    expect(furnitureInside(els, sq).map((e) => e.id)).toEqual(["a"]);
  });
});
