/*
 * Modelo 3D a partir da planta (sem React, sem three.js): paredes sólidas com vãos, para a vista 3D.
 * Coordenadas da planta em metros (x para a direita, y para baixo); z é a altura.
 */
import { EPS, LINK_DIST, edgeSpan, pointInPolygon, type Pt } from "./index";
import { OPENING_H, OPENING_TOL } from "./obra";

export const EXT_WALL_3D = 0.2; // m: espessura assumida das paredes exteriores (a planta não a diz)
export const SILL_H = 0.9; // m: altura do parapeito das janelas, por omissão
export const EYE_H = 1.6; // m: altura dos olhos ao andar dentro do imóvel

/** Uma caixa de parede: centro na planta, comprimento ao longo da parede, espessura e alturas. */
export type WallBox = { o: "h" | "v"; cx: number; cy: number; len: number; t: number; z0: number; z1: number };

type RoomLike = { id: string; pts: Pt[]; ceiling_h?: number | null };
type ElLike = { type: string; x: number; y: number; ori: "h" | "v"; w: number; h?: number };

const isWindow = (t: string) => t === "janela";

/** Aberturas numa face (uma aresta da divisão), ordenadas ao longo dela. */
function openingsOnEdge(e: ReturnType<typeof edgeSpan>, els: ElLike[]) {
  return els
    .filter((el) => el.type in OPENING_H && el.ori === e.o)
    .filter((el) => {
      const across = e.o === "h" ? el.y : el.x;
      const along = e.o === "h" ? el.x : el.y;
      return Math.abs(across - e.c) <= OPENING_TOL + EPS && along >= e.lo - EPS && along <= e.hi + EPS;
    })
    .map((el) => {
      const along = el.ori === "h" ? el.x : el.y;
      const a0 = Math.max(e.lo, along - el.w / 2);
      const a1 = Math.min(e.hi, along + el.w / 2);
      const top = el.h ?? OPENING_H[el.type];
      return { a0, a1, z0: isWindow(el.type) ? SILL_H : 0, z1: isWindow(el.type) ? SILL_H + top : top, window: isWindow(el.type) };
    })
    .filter((o) => o.a1 - o.a0 > 0.05)
    .sort((p, q) => p.a0 - q.a0);
}

/**
 * Paredes de todas as divisões. Cada face ganha uma «pele» de parede para fora da divisão:
 * metade do intervalo até à divisão vizinha (as duas peles fecham a parede) ou 20 cm numa parede exterior.
 * Portas, portas de correr e vãos abrem a parede até à sua altura; janelas deixam parapeito e padieira.
 */
export function buildWalls(rooms: RoomLike[], els: ElLike[], height: number): WallBox[] {
  const out: WallBox[] = [];
  for (const r of rooms) {
    const H = r.ceiling_h && r.ceiling_h > 1 ? r.ceiling_h : height;
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeSpan(r.pts, i);
      const mid = (e.lo + e.hi) / 2;
      // lado de fora da face
      const probe: Pt = e.o === "h" ? [mid, e.c + 0.02] : [e.c + 0.02, mid];
      const outSign = pointInPolygon(probe, r.pts) ? -1 : 1;
      // vizinha do outro lado?
      let gap: number | null = null;
      for (const q of rooms) {
        if (q.id === r.id) continue;
        for (let j = 0; j < q.pts.length; j++) {
          const f = edgeSpan(q.pts, j);
          if (f.o !== e.o) continue;
          const d = (f.c - e.c) * outSign;
          if (d < -EPS || d > LINK_DIST + EPS) continue;
          if (Math.min(e.hi, f.hi) - Math.max(e.lo, f.lo) < 0.05) continue;
          if (gap == null || d < gap) gap = d;
        }
      }
      const t = gap != null ? Math.max(gap / 2, 0.005) : EXT_WALL_3D;
      const ext = gap == null ? EXT_WALL_3D : 0; // nas exteriores, prolonga para fechar os cantos
      const c = e.c + (outSign * t) / 2;
      const ops = openingsOnEdge(e, els);
      // troços cheios entre aberturas
      let cur = e.lo - ext;
      const seg = (a0: number, a1: number, z0: number, z1: number) => {
        if (a1 - a0 < 0.01 || z1 - z0 < 0.01) return;
        const along = (a0 + a1) / 2;
        out.push({ o: e.o, cx: e.o === "h" ? along : c, cy: e.o === "h" ? c : along, len: a1 - a0, t, z0, z1: z1 });
      };
      for (const op of ops) {
        seg(cur, op.a0, 0, H);
        seg(op.a0, op.a1, op.z1, H); // padieira
        if (op.window) seg(op.a0, op.a1, 0, op.z0); // parapeito
        cur = op.a1;
      }
      seg(cur, e.hi + ext, 0, H);
    }
  }
  return out;
}

/** Vidros das janelas e portas de correr, para desenhar no 3D. */
export function buildGlass(els: ElLike[]): { o: "h" | "v"; cx: number; cy: number; len: number; z0: number; z1: number }[] {
  return els
    .filter((el) => el.type === "janela" || el.type === "correr")
    .map((el) => {
      const top = el.h ?? OPENING_H[el.type];
      const z0 = el.type === "janela" ? SILL_H : 0;
      return { o: el.ori, cx: el.x, cy: el.y, len: el.w, z0, z1: z0 + top };
    });
}

/** Segmento [a,b] cruza a caixa (na planta)? */
function segHitsBox(a: Pt, b: Pt, w: WallBox): boolean {
  const hx = (w.o === "h" ? w.len : w.t) / 2;
  const hy = (w.o === "h" ? w.t : w.len) / 2;
  const x0 = w.cx - hx;
  const x1 = w.cx + hx;
  const y0 = w.cy - hy;
  const y1 = w.cy + hy;
  // Liang–Barsky
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) {
      if (r > t1) return false;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return false;
      if (r < t1) t1 = r;
    }
    return true;
  };
  return clip(-dx, a[0] - x0) && clip(dx, x1 - a[0]) && clip(-dy, a[1] - y0) && clip(dy, y1 - a[1]) && t0 <= t1;
}

/**
 * Pode-se andar em linha reta de `from` para `to`? Não pode atravessar paredes ao nível do chão
 * (as portas deixam passar; as janelas não, porque têm parapeito) e o destino tem de estar dentro de uma divisão.
 */
export function canWalk(from: Pt, to: Pt, walls: WallBox[], rooms: { pts: Pt[] }[]): boolean {
  if (!rooms.some((r) => pointInPolygon(to, r.pts))) return false;
  return !walls.some((w) => w.z0 < 0.3 && segHitsBox(from, to, w));
}

/** Divisão onde está um ponto (a mais pequena, se houver sobreposição). */
export function roomAt<R extends { pts: Pt[] }>(p: Pt, rooms: R[]): R | null {
  const hits = rooms.filter((r) => pointInPolygon(p, r.pts));
  if (!hits.length) return null;
  const area = (q: Pt[]) => Math.abs(q.reduce((s, a, i) => s + a[0] * q[(i + 1) % q.length][1] - q[(i + 1) % q.length][0] * a[1], 0)) / 2;
  return hits.sort((a, b) => area(a.pts) - area(b.pts))[0];
}
