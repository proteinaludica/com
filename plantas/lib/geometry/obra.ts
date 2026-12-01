/* Quantidades para obra: áreas de paredes (com pé direito), tetos e orçamento por preço/m². Sem React. */
import { EPS, edgeSpan, polygonArea, round, type Pt } from "./index";

/** Alturas por omissão dos vãos (m), para descontar nas paredes. */
export const OPENING_H: Record<string, number> = { porta: 2.1, correr: 2.1, vao: 2.1, janela: 1.2 };

/** Distância máxima (m) entre o eixo de uma abertura e a face da parede para contar nessa divisão. */
export const OPENING_TOL = 0.35;

type RoomLike = { id: string; type: string; pts: Pt[]; ceiling_h?: number | null };
type ElLike = { type: string; x: number; y: number; ori: "h" | "v"; w: number; h?: number };

export function perimeter(pts: Pt[]): number {
  let p = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    p += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return p;
}

/** Aberturas (portas, janelas, vãos) que estão numa parede desta divisão. */
export function openingsOf<E extends ElLike>(pts: Pt[], els: E[]): E[] {
  return els.filter((el) => {
    if (!(el.type in OPENING_H)) return false;
    for (let i = 0; i < pts.length; i++) {
      const e = edgeSpan(pts, i);
      if (e.o !== el.ori) continue;
      const across = e.o === "h" ? el.y : el.x;
      const along = e.o === "h" ? el.x : el.y;
      if (Math.abs(across - e.c) <= OPENING_TOL + EPS && along >= e.lo - EPS && along <= e.hi + EPS) return true;
    }
    return false;
  });
}

/** Pé direito de uma divisão: a exceção da divisão ou o do piso. */
export function ceilingOf(room: { ceiling_h?: number | null }, floorH: number | null): number | null {
  return room.ceiling_h && room.ceiling_h > 0 ? room.ceiling_h : floorH && floorH > 0 ? floorH : null;
}

export type RoomQty = {
  id: string;
  type: string;
  h: number | null; // pé direito usado
  floor: number; // m² de chão (= teto)
  ceiling: number; // m² de teto
  walls: number | null; // m² de paredes sem as aberturas (nulo sem pé direito)
};

/** Quantidades de uma divisão. As aberturas descontam-se nas duas divisões de cada lado da parede. */
export function roomQty(room: RoomLike, els: ElLike[], floorH: number | null): RoomQty {
  const area = polygonArea(room.pts);
  const h = ceilingOf(room, floorH);
  let walls: number | null = null;
  if (h != null) {
    const gross = perimeter(room.pts) * h;
    const holes = openingsOf(room.pts, els).reduce((t, el) => t + el.w * Math.min(el.h ?? OPENING_H[el.type], h), 0);
    walls = round(Math.max(0, gross - holes), 2);
  }
  return { id: room.id, type: room.type, h, floor: round(area, 2), ceiling: round(area, 2), walls };
}

/**
 * Base de medição de um trabalho:
 * - chão, paredes, teto: m² das divisões dos tipos escolhidos (acabamentos);
 * - area: m² de área útil de todas as divisões (ex.: eletricidade);
 * - roupeiros: metros lineares de roupeiros postos na planta;
 * - agua: pontos de água das peças postas na planta (canalização);
 * - verba: valor fixo (quantidade 1).
 */
export type WorkBase = "chao" | "paredes" | "teto" | "area" | "roupeiros" | "agua" | "verba";

/** Trabalhos «à parte» (instalações e roupeiros): não dependem dos tipos de divisão. */
export const APART_BASES: WorkBase[] = ["area", "roupeiros", "agua", "verba"];
export const isApart = (b: WorkBase) => APART_BASES.includes(b);

/** Unidade de cada base, para mostrar ao lado do preço. */
export const BASE_UNIT: Record<WorkBase, string> = {
  chao: "m²",
  paredes: "m²",
  teto: "m²",
  area: "m²",
  roupeiros: "m",
  agua: "ponto",
  verba: "vb",
};

/** Contagens tiradas das peças postas na planta. */
export type Fixtures = { wardrobeM: number; waterPoints: number };

/** Soma os metros de roupeiro (largura) e os pontos de água das peças da planta. */
export function fixturesOf(
  els: { type: string; sym?: string; w: number }[],
  library: { id: string; water?: number; wardrobe?: boolean }[],
): Fixtures {
  let wardrobeM = 0;
  let waterPoints = 0;
  for (const el of els) {
    if (el.type !== "movel" || !el.sym) continue;
    const pc = library.find((p) => p.id === el.sym);
    if (!pc) continue;
    if (pc.wardrobe) wardrobeM += el.w;
    waterPoints += pc.water ?? 0;
  }
  return { wardrobeM: round(wardrobeM, 2), waterPoints };
}
export type Work = { id: string; name: string; base: WorkBase; price: number; types: string[] };

/** Trabalhos de partida (preços a 0: o Carlo escreve os seus). */
export const DEFAULT_WORKS: Work[] = [
  { id: "pint_paredes", name: "Pintura de paredes", base: "paredes", price: 0, types: ["sala", "quarto", "circ", "arrumos"] },
  { id: "pint_tetos", name: "Pintura de tetos", base: "teto", price: 0, types: ["sala", "cozinha", "quarto", "wc", "circ", "arrumos"] },
  { id: "pavimento", name: "Pavimento", base: "chao", price: 0, types: ["sala", "quarto", "circ", "arrumos"] },
  { id: "pav_ceramico", name: "Pavimento cerâmico", base: "chao", price: 0, types: ["cozinha", "wc"] },
  { id: "azulejo", name: "Revestimento de paredes (azulejo)", base: "paredes", price: 0, types: ["cozinha", "wc"] },
  ...apartDefaults(),
];

/** Trabalhos à parte de partida: roupeiros, canalização e eletricidade. */
export function apartDefaults(): Work[] {
  return [
    { id: "roupeiros", name: "Roupeiros", base: "roupeiros", price: 0, types: [] },
    { id: "canalizacao", name: "Canalização", base: "agua", price: 0, types: [] },
    { id: "eletricidade", name: "Eletricidade", base: "area", price: 0, types: [] },
  ];
}

/** Trabalhos gravados antes de haver «à parte» recebem os de partida (uma vez). */
export function withApartDefaults(works: Work[]): Work[] {
  return works.some((w) => isApart(w.base)) ? works : [...works, ...apartDefaults()];
}

export type WorkLine = { id: string; name: string; base: WorkBase; qty: number; price: number; total: number; missingH: boolean };

/** Orçamento: para cada trabalho, soma os m² das divisões dos tipos escolhidos e multiplica pelo preço. */
export function budget(
  qs: RoomQty[],
  works: Work[],
  fx: Fixtures = { wardrobeM: 0, waterPoints: 0 },
): { lines: WorkLine[]; total: number; finishes: number; apart: number } {
  const lines = works.map((w) => {
    let qty = 0;
    let missingH = false;
    if (w.base === "area") qty = qs.reduce((t, q) => t + q.floor, 0);
    else if (w.base === "roupeiros") qty = fx.wardrobeM;
    else if (w.base === "agua") qty = fx.waterPoints;
    else if (w.base === "verba") qty = 1;
    else for (const q of qs) {
      if (!w.types.includes(q.type)) continue;
      if (w.base === "chao") qty += q.floor;
      else if (w.base === "teto") qty += q.ceiling;
      else if (q.walls == null) missingH = true;
      else qty += q.walls;
    }
    qty = round(qty, 2);
    return { id: w.id, name: w.name, base: w.base, qty, price: w.price, total: round(qty * w.price, 2), missingH };
  });
  const sum = (ls: WorkLine[]) => round(ls.reduce((t, l) => t + l.total, 0), 2);
  const apart = sum(lines.filter((l) => isApart(l.base)));
  const finishes = sum(lines.filter((l) => !isApart(l.base)));
  return { lines, total: round(finishes + apart, 2), finishes, apart };
}
