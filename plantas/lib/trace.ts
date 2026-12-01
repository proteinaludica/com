import type { Pt } from "./geometry";

/** Formato de `variants.data`, igual ao do protótipo. Tudo em metros, origem no canto superior esquerdo da imagem. */
export type RoomType = "sala" | "cozinha" | "quarto" | "wc" | "circ" | "arrumos" | "ext";
export type ElType = "porta" | "correr" | "vao" | "janela" | "pilar" | "courette" | "movel";

export type Room = {
  id: string;
  name: string;
  type: RoomType;
  pts: Pt[];
  declared_area?: number | null;
  ceiling_h?: number | null; // pé direito desta divisão (exceção ao do piso, ex.: teto falso)
};
export type El = {
  id: string;
  type: ElType;
  label: string;
  x: number; // centro (m)
  y: number;
  ori: "h" | "v"; // h = ao longo de uma parede horizontal
  w: number; // largura do vão ou lado (m)
  h?: number; // altura do vão (m); se faltar, usa-se a de omissão (porta 2,10; janela 1,20)
  d?: number; // profundidade (pilar, courette)
  confirm?: boolean; // a confirmar na visita
  sym?: string; // móveis: id da peça na biblioteca
  rot?: number; // móveis: 0-3 (passos de 90°)
  swing?: 1 | -1; // portas: abre para +y/+x (1) ou −y/−x (−1); se faltar, escolhe-se sozinho
  hinge?: "start" | "end"; // portas: dobradiça no início (esq./cima) ou no fim (dir./baixo) do vão
  leaves?: 1 | 2; // portas: uma ou duas folhas
};
export type TraceData = { rooms: Room[]; els: El[] };

export const EMPTY_TRACE: TraceData = { rooms: [], els: [] };

export const ROOM_TYPES: { id: RoomType; label: string; fill: string }[] = [
  { id: "sala", label: "Sala", fill: "#f4d58d" },
  { id: "cozinha", label: "Cozinha", fill: "#f2a65a" },
  { id: "quarto", label: "Quarto", fill: "#9cc5a1" },
  { id: "wc", label: "Casa de banho", fill: "#8ec5e8" },
  { id: "circ", label: "Circulação", fill: "#d9d4c7" },
  { id: "arrumos", label: "Arrumos", fill: "#c3b1e1" },
  { id: "ext", label: "Exterior", fill: "#b8e0b0" },
];

export const EL_TYPES: { id: ElType; label: string; w: number; d?: number }[] = [
  { id: "porta", label: "Porta", w: 0.8 },
  { id: "correr", label: "Porta de correr", w: 0.9 },
  { id: "vao", label: "Vão livre", w: 0.9 },
  { id: "janela", label: "Janela", w: 1.2 },
  { id: "pilar", label: "Pilar", w: 0.3, d: 0.3 },
  { id: "courette", label: "Courette", w: 0.5, d: 0.5 },
];

/**
 * Biblioteca de móveis e equipamento (medidas em metros: w = largura, d = profundidade).
 * draw: desenho de outra peça a reutilizar; water: pontos de água (canalização); wardrobe: conta nos metros de roupeiro.
 */
export type Piece = { id: string; label: string; group: string; w: number; d: number; draw?: string; water?: number; wardrobe?: boolean };
export const FURNITURE: Piece[] = [
  { id: "cama_casal", label: "Cama de casal", group: "Quarto", w: 1.6, d: 2.0 },
  { id: "cama_solteiro", label: "Cama de solteiro", group: "Quarto", w: 0.9, d: 1.9 },
  { id: "cabeceira", label: "Mesa de cabeceira", group: "Quarto", w: 0.45, d: 0.4 },
  { id: "comoda", label: "Cómoda", group: "Quarto", w: 1.0, d: 0.5 },
  { id: "roupeiro", label: "Roupeiro (módulo)", group: "Roupeiros", w: 0.6, d: 0.6, wardrobe: true },
  { id: "roupeiro_100", label: "Roupeiro 1 m", group: "Roupeiros", w: 1.0, d: 0.6, draw: "roupeiro", wardrobe: true },
  { id: "roupeiro_150", label: "Roupeiro 1,5 m", group: "Roupeiros", w: 1.5, d: 0.6, draw: "roupeiro", wardrobe: true },
  { id: "roupeiro_200", label: "Roupeiro 2 m", group: "Roupeiros", w: 2.0, d: 0.6, draw: "roupeiro", wardrobe: true },
  { id: "roupeiro_correr", label: "Roupeiro de correr 2,4 m", group: "Roupeiros", w: 2.4, d: 0.65, draw: "roupeiro", wardrobe: true },
  { id: "sofa3", label: "Sofá 3 lugares", group: "Sala", w: 2.2, d: 0.9 },
  { id: "sofa2", label: "Sofá 2 lugares", group: "Sala", w: 1.6, d: 0.9 },
  { id: "mesa_centro", label: "Mesa de centro", group: "Sala", w: 1.1, d: 0.6 },
  { id: "mesa_jantar", label: "Mesa de jantar", group: "Sala", w: 1.8, d: 0.9 },
  { id: "cadeira", label: "Cadeira", group: "Sala", w: 0.45, d: 0.5 },
  { id: "movel_tv", label: "Móvel de TV", group: "Sala", w: 1.8, d: 0.45 },
  { id: "modulo_cozinha", label: "Módulo baixo 60", group: "Cozinha", w: 0.6, d: 0.6 },
  { id: "modulo_40", label: "Módulo baixo 40", group: "Cozinha", w: 0.4, d: 0.6, draw: "modulo_cozinha" },
  { id: "modulo_80", label: "Módulo baixo 80", group: "Cozinha", w: 0.8, d: 0.6, draw: "modulo_cozinha" },
  { id: "modulo_canto", label: "Módulo de canto", group: "Cozinha", w: 0.9, d: 0.9, draw: "modulo_cozinha" },
  { id: "coluna_forno", label: "Coluna forno/micro-ondas", group: "Cozinha", w: 0.6, d: 0.6, draw: "frigorifico" },
  { id: "despenseiro", label: "Coluna despenseiro", group: "Cozinha", w: 0.6, d: 0.6, draw: "frigorifico" },
  { id: "frigorifico", label: "Frigorífico", group: "Cozinha", w: 0.7, d: 0.65 },
  { id: "frigorifico_am", label: "Frigorífico americano", group: "Cozinha", w: 0.91, d: 0.72, draw: "frigorifico", water: 1 },
  { id: "placa", label: "Placa / fogão", group: "Cozinha", w: 0.6, d: 0.6 },
  { id: "lava_loica", label: "Lava-loiça", group: "Cozinha", w: 0.8, d: 0.6, water: 1 },
  { id: "maquina_loica", label: "Máquina de lavar loiça", group: "Cozinha", w: 0.6, d: 0.6, draw: "maquina_lavar", water: 1 },
  { id: "ilha", label: "Ilha", group: "Cozinha", w: 1.8, d: 0.9 },
  { id: "sanita", label: "Sanita", group: "Casa de banho", w: 0.4, d: 0.7, water: 1 },
  { id: "sanita_suspensa", label: "Sanita suspensa", group: "Casa de banho", w: 0.36, d: 0.54, draw: "sanita", water: 1 },
  { id: "bide", label: "Bidé", group: "Casa de banho", w: 0.4, d: 0.55, water: 1 },
  { id: "lavatorio", label: "Lavatório", group: "Casa de banho", w: 0.6, d: 0.45, water: 1 },
  { id: "movel_lavatorio", label: "Móvel com lavatório 80", group: "Casa de banho", w: 0.8, d: 0.46, draw: "lavatorio", water: 1 },
  { id: "lavatorio_duplo", label: "Móvel com 2 lavatórios", group: "Casa de banho", w: 1.2, d: 0.46, draw: "lavatorio", water: 2 },
  { id: "duche", label: "Base de duche 90×90", group: "Casa de banho", w: 0.9, d: 0.9, water: 1 },
  { id: "duche_120", label: "Base de duche 120×80", group: "Casa de banho", w: 1.2, d: 0.8, draw: "duche", water: 1 },
  { id: "duche_160", label: "Base de duche 160×80", group: "Casa de banho", w: 1.6, d: 0.8, draw: "duche", water: 1 },
  { id: "banheira", label: "Banheira", group: "Casa de banho", w: 1.7, d: 0.75, water: 1 },
  { id: "maquina_lavar", label: "Máquina de lavar roupa", group: "Lavandaria", w: 0.6, d: 0.6, water: 1 },
  { id: "maquina_secar", label: "Máquina de secar", group: "Lavandaria", w: 0.6, d: 0.6, draw: "maquina_lavar" },
  { id: "tanque", label: "Tanque", group: "Lavandaria", w: 0.6, d: 0.5, draw: "lava_loica", water: 1 },
];

/** Desenho a usar para uma peça (as variantes reutilizam o desenho da peça base). */
export function drawSym(sym: string | undefined): string {
  if (!sym) return "";
  return FURNITURE.find((f) => f.id === sym)?.draw ?? sym;
}

/** Dimensões no plano de uma peça, consoante a rotação (0-3). */
export function pieceSize(el: { w: number; d?: number; rot?: number }): { w: number; h: number } {
  const d = el.d ?? 0.6;
  return (el.rot ?? 0) % 2 === 0 ? { w: el.w, h: d } : { w: d, h: el.w };
}

export function roomFill(t: RoomType): string {
  return ROOM_TYPES.find((r) => r.id === t)?.fill ?? "#ddd";
}

export function elLabel(t: ElType): string {
  if (t === "movel") return "Móvel";
  return EL_TYPES.find((e) => e.id === t)?.label ?? t;
}

export function newId(prefix: string): string {
  return `${prefix}${Math.random().toString(36).slice(2, 8)}`;
}

/** Garante que dados vindos da base de dados têm o formato esperado. */
export function normalizeTrace(raw: unknown): TraceData {
  const d = (raw ?? {}) as Partial<TraceData>;
  return {
    rooms: Array.isArray(d.rooms) ? d.rooms.filter((r) => Array.isArray(r?.pts) && r.pts.length >= 3) : [],
    els: Array.isArray(d.els) ? d.els.filter((e) => typeof e?.x === "number" && typeof e?.y === "number") : [],
  };
}
