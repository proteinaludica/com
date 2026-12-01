/**
 * Geometria pura (sem React). Unidade: metros. Eixo y para baixo, como na imagem.
 * Divisões = polígonos ortogonais pelas faces interiores; área pela fórmula do polígono.
 */

export type Pt = [number, number];

export const EPS = 1e-6;

/** Arredonda a um passo (por defeito 5 cm) e limpa ruído de vírgula flutuante. */
export function snap(v: number, step = 0.05): number {
  if (step <= 0) return v;
  return Math.round(Math.round(v / step) * step * 1e6) / 1e6;
}

export function round(v: number, decimals = 3): number {
  const k = 10 ** decimals;
  return Math.round(v * k) / k;
}

/** Área (m²) pela fórmula do polígono (shoelace), sempre positiva. */
export function polygonArea(pts: Pt[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    s += x1 * y2 - x2 * y1;
  }
  return Math.abs(s) / 2;
}

export function bbox(pts: Pt[]): { x0: number; y0: number; x1: number; y1: number; w: number; h: number } {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const y0 = Math.min(...ys);
  const y1 = Math.max(...ys);
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}

/** Retângulo (sentido dos ponteiros do relógio no ecrã) a partir de dois cantos quaisquer. */
export function rectFromCorners(a: Pt, b: Pt): Pt[] {
  const x0 = Math.min(a[0], b[0]);
  const x1 = Math.max(a[0], b[0]);
  const y0 = Math.min(a[1], b[1]);
  const y1 = Math.max(a[1], b[1]);
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function isOrthogonal(pts: Pt[]): boolean {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (Math.abs(a[0] - b[0]) > EPS && Math.abs(a[1] - b[1]) > EPS) return false;
  }
  return true;
}

/** Orientação de uma aresta: "h" (horizontal) ou "v" (vertical). */
export function edgeOrientation(pts: Pt[], i: number): "h" | "v" {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  return Math.abs(a[1] - b[1]) < EPS ? "h" : "v";
}

/**
 * Move a aresta i (de pts[i] a pts[i+1]) perpendicularmente para a coordenada `to`.
 * Num polígono ortogonal, as arestas vizinhas esticam ou encolhem.
 */
export function moveEdgeTo(pts: Pt[], i: number, to: number): Pt[] {
  const n = pts.length;
  const j = (i + 1) % n;
  const out = pts.map((p) => [p[0], p[1]] as Pt);
  if (edgeOrientation(pts, i) === "h") {
    out[i][1] = to;
    out[j][1] = to;
  } else {
    out[i][0] = to;
    out[j][0] = to;
  }
  return out;
}

/** Remove pontos repetidos e pontos a meio de segmentos retos. */
export function simplify(pts: Pt[]): Pt[] {
  let p = pts.filter((q, i) => {
    const r = pts[(i + 1) % pts.length];
    return Math.abs(q[0] - r[0]) > EPS || Math.abs(q[1] - r[1]) > EPS;
  });
  let changed = true;
  while (changed && p.length > 3) {
    changed = false;
    for (let i = 0; i < p.length; i++) {
      const a = p[(i - 1 + p.length) % p.length];
      const b = p[i];
      const c = p[(i + 1) % p.length];
      const collinear =
        (Math.abs(a[0] - b[0]) < EPS && Math.abs(b[0] - c[0]) < EPS) || (Math.abs(a[1] - b[1]) < EPS && Math.abs(b[1] - c[1]) < EPS);
      if (collinear) {
        p = p.filter((_, k) => k !== i);
        changed = true;
        break;
      }
    }
  }
  return p;
}

/** Ponto dentro do polígono (regra par/ímpar). */
export function pointInPolygon(pt: Pt, pts: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Junta dois polígonos ortogonais que se tocam ou sobrepõem (ex.: dois retângulos → L).
 * Devolve null se não se tocarem ou se o resultado tiver buracos/partes separadas.
 * Método: grelha comprimida pelas coordenadas de ambos, células cobertas, contorno.
 */
export function unionOrthogonal(a: Pt[], b: Pt[]): Pt[] | null {
  const xs = uniqSorted([...a, ...b].map((p) => p[0]));
  const ys = uniqSorted([...a, ...b].map((p) => p[1]));
  const W = xs.length - 1;
  const H = ys.length - 1;
  const filled: boolean[][] = [];
  let count = 0;
  for (let j = 0; j < H; j++) {
    filled.push([]);
    for (let i = 0; i < W; i++) {
      const c: Pt = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
      const f = pointInPolygon(c, a) || pointInPolygon(c, b);
      filled[j].push(f);
      if (f) count++;
    }
  }
  if (count === 0) return null;
  const at = (i: number, j: number) => i >= 0 && j >= 0 && i < W && j < H && filled[j][i];

  // Uma só peça (4-vizinhança)?
  const seen = new Set<string>();
  const start = (() => {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (filled[j][i]) return [i, j];
    return [0, 0];
  })();
  const stack = [start];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const k = `${i},${j}`;
    if (seen.has(k) || !at(i, j)) continue;
    seen.add(k);
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  if (seen.size !== count) return null;

  // Arestas de fronteira orientadas (células à direita do sentido de percurso no ecrã, y para baixo).
  type E = { from: string; to: string; a: Pt; b: Pt };
  const edges: E[] = [];
  const P = (i: number, j: number): Pt => [xs[i], ys[j]];
  const key = (p: Pt) => `${p[0]},${p[1]}`;
  const add = (p: Pt, q: Pt) => edges.push({ from: key(p), to: key(q), a: p, b: q });
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      if (!filled[j][i]) continue;
      if (!at(i, j - 1)) add(P(i, j), P(i + 1, j)); // topo, para a direita
      if (!at(i + 1, j)) add(P(i + 1, j), P(i + 1, j + 1)); // direita, para baixo
      if (!at(i, j + 1)) add(P(i + 1, j + 1), P(i, j + 1)); // fundo, para a esquerda
      if (!at(i - 1, j)) add(P(i, j + 1), P(i, j)); // esquerda, para cima
    }
  const byFrom = new Map<string, E[]>();
  for (const e of edges) byFrom.set(e.from, [...(byFrom.get(e.from) ?? []), e]);
  const used = new Set<E>();
  const first = edges[0];
  const ring: Pt[] = [first.a];
  let cur = first;
  used.add(cur);
  while (cur.to !== first.from) {
    const next = (byFrom.get(cur.to) ?? []).find((e) => !used.has(e));
    if (!next) return null;
    ring.push(next.a);
    used.add(next);
    cur = next;
  }
  if (used.size !== edges.length) return null; // há buracos
  return simplify(ring);
}

function uniqSorted(v: number[]): number[] {
  const s = [...v].sort((p, q) => p - q);
  return s.filter((x, i) => i === 0 || Math.abs(x - s[i - 1]) > EPS);
}

/** Divide um polígono ortogonal por uma linha vertical (x) ou horizontal (y). Devolve as duas partes ou null. */
export function splitOrthogonal(pts: Pt[], axis: "x" | "y", at: number): [Pt[], Pt[]] | null {
  const b = bbox(pts);
  const lo = axis === "x" ? b.x0 : b.y0;
  const hi = axis === "x" ? b.x1 : b.y1;
  if (at <= lo + EPS || at >= hi - EPS) return null;
  const big = 1e4;
  const halfA = axis === "x" ? rectFromCorners([-big, -big], [at, big]) : rectFromCorners([-big, -big], [big, at]);
  const halfB = axis === "x" ? rectFromCorners([at, -big], [big, big]) : rectFromCorners([-big, at], [big, big]);
  const pa = intersectOrthogonal(pts, halfA);
  const pb = intersectOrthogonal(pts, halfB);
  if (!pa || !pb) return null;
  return [pa, pb];
}

export const NEW_WALL = 0.1; // m: espessura de uma parede acrescentada

/**
 * Acrescenta uma parede: divide a divisão em `at` (eixo x = parede vertical, y = parede horizontal),
 * deixando `t` metros de parede entre as duas partes. Null se não couber.
 */
export function splitWithWall(pts: Pt[], axis: "x" | "y", at: number, t = NEW_WALL): [Pt[], Pt[]] | null {
  const b = bbox(pts);
  const lo = axis === "x" ? b.x0 : b.y0;
  const hi = axis === "x" ? b.x1 : b.y1;
  const a0 = at - t / 2;
  const a1 = at + t / 2;
  if (a0 <= lo + EPS || a1 >= hi - EPS) return null;
  const big = 1e4;
  const halfA = axis === "x" ? rectFromCorners([-big, -big], [a0, big]) : rectFromCorners([-big, -big], [big, a0]);
  const halfB = axis === "x" ? rectFromCorners([a1, -big], [big, big]) : rectFromCorners([-big, a1], [big, big]);
  const pa = intersectOrthogonal(pts, halfA);
  const pb = intersectOrthogonal(pts, halfB);
  if (!pa || !pb) return null;
  return [pa.map(([x, y]) => [round(x, 4), round(y, 4)] as Pt), pb.map(([x, y]) => [round(x, 4), round(y, 4)] as Pt)];
}

/**
 * Parede entre duas divisões vizinhas: faces paralelas a menos de `maxGap` (45 cm), viradas uma para a outra
 * e com pelo menos 5 cm de sobreposição. Devolve o retângulo da parede (vazio se se tocam) ou null.
 */
export function wallBetween(a: Pt[], b: Pt[], maxGap = LINK_DIST): { rect: Pt[]; gap: number; o: "h" | "v" } | null {
  let best: { rect: Pt[]; gap: number; o: "h" | "v"; len: number } | null = null;
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < b.length; j++) {
      const ea = edgeSpan(a, i);
      const eb = edgeSpan(b, j);
      if (ea.o !== eb.o) continue;
      const gap = Math.abs(eb.c - ea.c);
      if (gap > maxGap + EPS) continue;
      const lo = Math.max(ea.lo, eb.lo);
      const hi = Math.min(ea.hi, eb.hi);
      if (hi - lo < 0.05) continue;
      const c0 = Math.min(ea.c, eb.c);
      const c1 = Math.max(ea.c, eb.c);
      const rect = ea.o === "h" ? rectFromCorners([lo, c0], [hi, c1]) : rectFromCorners([c0, lo], [c1, hi]);
      // o espaço entre as faces tem de ficar fora das duas divisões (faces viradas uma para a outra)
      const mid = (c0 + c1) / 2;
      const along = (lo + hi) / 2;
      const pm: Pt = ea.o === "h" ? [along, mid] : [mid, along];
      if (gap > EPS && (pointInPolygon(pm, a) || pointInPolygon(pm, b))) continue;
      // e as divisões ficam de lados opostos
      const pa: Pt = ea.o === "h" ? [along, ea.c + (ea.c < eb.c ? -0.01 : 0.01)] : [ea.c + (ea.c < eb.c ? -0.01 : 0.01), along];
      const pb: Pt = eb.o === "h" ? [along, eb.c + (eb.c < ea.c ? -0.01 : 0.01)] : [eb.c + (eb.c < ea.c ? -0.01 : 0.01), along];
      if (gap > EPS && !(pointInPolygon(pa, a) && pointInPolygon(pb, b))) continue;
      if (!best || hi - lo > best.len) best = { rect, gap, o: ea.o, len: hi - lo };
    }
  return best ? { rect: best.rect, gap: best.gap, o: best.o } : null;
}

/** Junta duas divisões vizinhas tirando a parede entre elas. Null se não forem vizinhas ou não der uma só peça. */
export function joinAcrossWall(a: Pt[], b: Pt[]): Pt[] | null {
  const w = wallBetween(a, b);
  if (!w) return unionOrthogonal(a, b);
  let u: Pt[] | null = w.gap > EPS ? unionOrthogonal(a, w.rect) : a;
  if (!u) return null;
  u = unionOrthogonal(u, b);
  return u ? u.map(([x, y]) => [round(x, 4), round(y, 4)] as Pt) : null;
}

/** Desloca um polígono (para mover ou copiar uma divisão). */
export function translatePts(pts: Pt[], dx: number, dy: number): Pt[] {
  return pts.map(([x, y]) => [round(x + dx, 4), round(y + dy, 4)] as Pt);
}

/** Interseção de um polígono ortogonal com um retângulo (para dividir). Null se não for uma só peça. */
export function intersectOrthogonal(pts: Pt[], rect: Pt[]): Pt[] | null {
  const r = bbox(rect);
  const xs = uniqSorted([...pts.map((p) => p[0]), r.x0, r.x1]).filter((x) => x >= r.x0 - EPS && x <= r.x1 + EPS);
  const ys = uniqSorted([...pts.map((p) => p[1]), r.y0, r.y1]).filter((y) => y >= r.y0 - EPS && y <= r.y1 + EPS);
  // Constrói a peça como união das células dentro de ambos.
  let acc: Pt[] | null = null;
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const c: Pt = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
      if (!pointInPolygon(c, pts)) continue;
      const cell = rectFromCorners([xs[i], ys[j]], [xs[i + 1], ys[j + 1]]);
      acc = acc ? unionOrthogonal(acc, cell) : cell;
      if (!acc) return null;
    }
  return acc;
}

/** Centro visual simples: centro do maior retângulo da grelha, ou do bbox se for retângulo. */
export function labelPoint(pts: Pt[]): Pt {
  const b = bbox(pts);
  const c: Pt = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
  if (pointInPolygon(c, pts)) return c;
  const xs = uniqSorted(pts.map((p) => p[0]));
  const ys = uniqSorted(pts.map((p) => p[1]));
  let best: Pt = c;
  let bestA = -1;
  for (let j = 0; j < ys.length - 1; j++)
    for (let i = 0; i < xs.length - 1; i++) {
      const m: Pt = [(xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2];
      const a = (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
      if (a > bestA && pointInPolygon(m, pts)) {
        best = m;
        bestA = a;
      }
    }
  return best;
}

/* ---------- Calibração ---------- */

export type Measure = { a: Pt; b: Pt; meters: number }; // a, b em píxeis da imagem

/** Direção dominante de uma medida: horizontal, vertical, ou diagonal (> 15° dos eixos). */
export function measureAxis(m: Measure): "x" | "y" | "diag" {
  const dx = Math.abs(m.b[0] - m.a[0]);
  const dy = Math.abs(m.b[1] - m.a[1]);
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (ang <= 15) return "x";
  if (ang >= 75) return "y";
  return "diag";
}

export function pxLength(m: Measure): number {
  return Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]);
}

/**
 * Escala (px por metro) em X e Y a partir de 1 ou 2 medidas.
 * 1 medida → mesma escala nos dois eixos. 2 medidas (uma horizontal e uma vertical) → escalas separadas
 * (plantas de imobiliária esticadas). Usa só a componente no eixo, para tolerar traços ligeiramente tortos.
 */
export function scaleFromMeasures(ms: Measure[]): { sx: number; sy: number } | null {
  const valid = ms.filter((m) => m.meters > 0 && pxLength(m) > 1);
  if (valid.length === 0) return null;
  const hx = valid.find((m) => measureAxis(m) === "x");
  const vy = valid.find((m) => measureAxis(m) === "y");
  const along = (m: Measure, axis: "x" | "y") => Math.abs(axis === "x" ? m.b[0] - m.a[0] : m.b[1] - m.a[1]) / m.meters;
  if (hx && vy) return { sx: along(hx, "x"), sy: along(vy, "y") };
  const m = valid[0];
  const k = measureAxis(m) === "diag" ? pxLength(m) / m.meters : along(m, measureAxis(m) as "x" | "y");
  return { sx: k, sy: k };
}

/** Diferença relativa entre a área calculada e a declarada (0,05 = 5 %). */
export function areaDiff(calculated: number, declared: number): number {
  if (!(declared > 0)) return 0;
  return (calculated - declared) / declared;
}

export const AREA_TOLERANCE = 0.03;

/** Ao mudar a escala, reescala geometria em metros para continuar nos mesmos píxeis da imagem. */
export function rescalePts(pts: Pt[], old: { sx: number; sy: number }, next: { sx: number; sy: number }): Pt[] {
  return pts.map(([x, y]) => [round((x * old.sx) / next.sx, 4), round((y * old.sy) / next.sy, 4)]);
}

/* ---------- Fase 3: paredes ligadas, encaixe, comparação ---------- */

export type EdgeRef = { roomId: string; edge: number };
type RoomLike = { id: string; pts: Pt[] };

/** Coordenada fixa da aresta (y se horizontal, x se vertical) e intervalo que cobre no outro eixo. */
export function edgeSpan(pts: Pt[], i: number): { o: "h" | "v"; c: number; lo: number; hi: number } {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  const o = edgeOrientation(pts, i);
  return o === "h"
    ? { o, c: a[1], lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]) }
    : { o, c: a[0], lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]) };
}

export const LINK_DIST = 0.45; // m
export const LINK_OVERLAP = 0.5; // 50 % da aresta mais curta

/**
 * Arestas de outras divisões que formam a mesma parede: paralelas, a menos de 45 cm,
 * e que se sobrepõem pelo menos 50 % (da mais curta).
 */
export function linkedEdges(rooms: RoomLike[], ref: EdgeRef): EdgeRef[] {
  const room = rooms.find((r) => r.id === ref.roomId);
  if (!room) return [];
  const m = edgeSpan(room.pts, ref.edge);
  // lado de fora da parede que se mexe: só acompanham divisões desse lado (do outro lado da parede),
  // nunca uma divisão desenhada dentro ou sobreposta a esta
  const mid = (m.lo + m.hi) / 2;
  const inProbe: Pt = m.o === "h" ? [mid, m.c + 0.01] : [m.c + 0.01, mid];
  const out_ = pointInPolygon(inProbe, room.pts) ? -1 : 1;
  const out: EdgeRef[] = [];
  for (const r of rooms) {
    if (r.id === ref.roomId) continue;
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeSpan(r.pts, i);
      if (e.o !== m.o || Math.abs(e.c - m.c) > LINK_DIST + EPS) continue;
      if ((e.c - m.c) * out_ < -EPS) continue; // fica para dentro desta divisão
      const lo = Math.max(e.lo, m.lo);
      const hi = Math.min(e.hi, m.hi);
      const ov = hi - lo;
      const shorter = Math.min(e.hi - e.lo, m.hi - m.lo);
      if (!(shorter > 0 && ov >= LINK_OVERLAP * shorter - EPS)) continue;
      // a vizinha tem de estar para lá da sua face (virada para esta) e não dentro desta divisão
      const a = (lo + hi) / 2;
      const p: Pt = m.o === "h" ? [a, e.c + out_ * 0.01] : [e.c + out_ * 0.01, a];
      if (!pointInPolygon(p, r.pts) || pointInPolygon(p, room.pts)) continue;
      out.push({ roomId: r.id, edge: i });
    }
  }
  return out;
}

/** Move a aresta principal para `to` e as ligadas pelo mesmo deslocamento (mantém a espessura da parede). */
export function moveLinked<R extends RoomLike>(rooms: R[], ref: EdgeRef, to: number, links: EdgeRef[]): R[] {
  const room = rooms.find((r) => r.id === ref.roomId);
  if (!room) return rooms;
  const delta = to - edgeSpan(room.pts, ref.edge).c;
  const moves = new Map<string, { edge: number; to: number }[]>();
  const add = (id: string, edge: number, t: number) => moves.set(id, [...(moves.get(id) ?? []), { edge, to: t }]);
  add(ref.roomId, ref.edge, to);
  for (const l of links) {
    const r = rooms.find((q) => q.id === l.roomId);
    if (r) add(l.roomId, l.edge, edgeSpan(r.pts, l.edge).c + delta);
  }
  return rooms.map((r) => {
    const ms = moves.get(r.id);
    if (!ms) return r;
    let pts = r.pts;
    for (const m of ms) pts = moveEdgeTo(pts, m.edge, m.to);
    return { ...r, pts };
  });
}

/** Desloca um ponto perpendicularmente se estiver sobre a parede (aberturas acompanham a parede). */
export function shiftIfOnWall(p: Pt, wall: { o: "h" | "v"; c: number; lo: number; hi: number }, delta: number, tol = 0.35): Pt {
  if (wall.o === "h") {
    if (Math.abs(p[1] - wall.c) <= tol && p[0] >= wall.lo - EPS && p[0] <= wall.hi + EPS) return [p[0], p[1] + delta];
  } else if (Math.abs(p[0] - wall.c) <= tol && p[1] >= wall.lo - EPS && p[1] <= wall.hi + EPS) return [p[0] + delta, p[1]];
  return p;
}

/**
 * Encaixe: dado o retângulo de uma peça (centro, largura, profundidade), encosta-o à face de parede
 * mais próxima (a menos de `tol`) em cada eixo. Devolve o novo centro.
 */
export function snapBoxToWalls(cx: number, cy: number, w: number, h: number, rooms: RoomLike[], tol = 0.15): Pt {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const r of rooms)
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeSpan(r.pts, i);
      (e.o === "v" ? xs : ys).push(e.c);
    }
  const best = (v: number, list: number[]) => {
    let b: number | null = null;
    for (const c of list) if (Math.abs(c - v) <= tol && (b == null || Math.abs(c - v) < Math.abs(b - v))) b = c;
    return b;
  };
  let nx = cx;
  let ny = cy;
  const L = best(cx - w / 2, xs);
  const R = best(cx + w / 2, xs);
  if (L != null && (R == null || Math.abs(L - (cx - w / 2)) <= Math.abs(R - (cx + w / 2)))) nx = L + w / 2;
  else if (R != null) nx = R - w / 2;
  const T = best(cy - h / 2, ys);
  const B = best(cy + h / 2, ys);
  if (T != null && (B == null || Math.abs(T - (cy - h / 2)) <= Math.abs(B - (cy + h / 2)))) ny = T + h / 2;
  else if (B != null) ny = B - h / 2;
  return [round(nx, 4), round(ny, 4)];
}

export const WALL_SNAP = 0.4; // m: distância máxima para uma porta ou janela encaixar numa parede
export const EXT_WALL_OFFSET = 0.1; // m: numa parede exterior, o eixo fica 10 cm para fora da face

/**
 * Parede mais próxima de um ponto (opcionalmente só numa direção), para encaixar portas e janelas.
 * Devolve o eixo da parede: a meio das duas faces quando há divisão do outro lado,
 * ou 10 cm para fora da face numa parede exterior. Nulo se não houver parede a menos de `tol`.
 */
export function nearestWall(p: Pt, rooms: RoomLike[], o?: "h" | "v", tol = WALL_SNAP): { o: "h" | "v"; c: number } | null {
  let best: { o: "h" | "v"; c: number; dist: number; room: RoomLike; along: number } | null = null;
  for (const r of rooms)
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeSpan(r.pts, i);
      if (o && e.o !== o) continue;
      const along = e.o === "h" ? p[0] : p[1];
      const across = e.o === "h" ? p[1] : p[0];
      if (along < e.lo - EPS || along > e.hi + EPS) continue;
      const dist = Math.abs(across - e.c);
      if (dist > tol + EPS || (best && dist >= best.dist)) continue;
      best = { o: e.o, c: e.c, dist, room: r, along };
    }
  if (!best) return null;
  const b = best;
  // face do outro lado da parede (outra divisão, paralela, a menos de 45 cm)
  let other: number | null = null;
  for (const r of rooms) {
    if (r.id === b.room.id) continue;
    for (let i = 0; i < r.pts.length; i++) {
      const e = edgeSpan(r.pts, i);
      const gap = Math.abs(e.c - b.c);
      if (e.o !== b.o || gap < EPS || gap > LINK_DIST + EPS) continue;
      if (b.along < e.lo - EPS || b.along > e.hi + EPS) continue;
      if (other == null || gap < Math.abs(other - b.c)) other = e.c;
    }
  }
  if (other != null) return { o: b.o, c: round((b.c + other) / 2, 4) };
  const probe: Pt = b.o === "h" ? [b.along, b.c + 0.05] : [b.c + 0.05, b.along];
  const outward = pointInPolygon(probe, b.room.pts) ? -1 : 1;
  return { o: b.o, c: round(b.c + outward * EXT_WALL_OFFSET, 4) };
}

/** Coloca uma porta ou janela na parede mais próxima (muda a direção e a posição); se não houver, fica igual. */
export function snapOpeningToWall<E extends { x: number; y: number; ori: "h" | "v" }>(el: E, rooms: RoomLike[], o?: "h" | "v", tol = WALL_SNAP): E {
  const w = nearestWall([el.x, el.y], rooms, o, tol);
  if (!w) return el;
  return w.o === "h" ? { ...el, ori: "h", y: w.c } : { ...el, ori: "v", x: w.c };
}

export type RoomChange = { id: string; name: string; before: number | null; now: number | null; changed: boolean };

/** Quadro antes → agora por divisão (pela id). */
export function compareRooms(before: { id: string; name: string; pts: Pt[] }[], now: { id: string; name: string; pts: Pt[] }[]): RoomChange[] {
  const b = new Map(before.map((r) => [r.id, r]));
  const out: RoomChange[] = now.map((r) => {
    const o = b.get(r.id);
    const a1 = polygonArea(r.pts);
    const a0 = o ? polygonArea(o.pts) : null;
    return { id: r.id, name: r.name, before: a0, now: a1, changed: a0 == null || Math.abs(a1 - a0) > 0.005 };
  });
  for (const o of before) if (!now.some((r) => r.id === o.id)) out.push({ id: o.id, name: o.name, before: polygonArea(o.pts), now: null, changed: true });
  return out;
}


/* ---------- Portas de batente ---------- */

export type DoorLeaf = { hinge: Pt; tip: Pt; jamb: Pt; r: number; sweep: 0 | 1 };

/**
 * Folhas de uma porta (em metros). `swing` = lado para onde abre (+1: +y ou +x; −1: o contrário);
 * `hinge` = ponta do vão com a dobradiça (início = esquerda/cima). Porta dupla: dobradiças nas duas pontas.
 * O arco vai da ponta da folha aberta até ao batente; `sweep` é a bandeira do SVG (eixo y para baixo).
 */
export function doorLeaves(
  e: { x: number; y: number; ori: "h" | "v"; w: number },
  swing: 1 | -1,
  hinge: "start" | "end" = "start",
  leaves: 1 | 2 = 1,
): DoorLeaf[] {
  const u: Pt = e.ori === "h" ? [1, 0] : [0, 1];
  const nrm: Pt = e.ori === "h" ? [0, swing] : [swing, 0];
  const c: Pt = [e.x, e.y];
  const at = (t: number): Pt => [c[0] + u[0] * t, c[1] + u[1] * t];
  const s = at(-e.w / 2);
  const t = at(e.w / 2);
  const leaf = (h: Pt, jamb: Pt, r: number): DoorLeaf => {
    const tip: Pt = [h[0] + nrm[0] * r, h[1] + nrm[1] * r];
    const cross = (tip[0] - h[0]) * (jamb[1] - h[1]) - (tip[1] - h[1]) * (jamb[0] - h[0]);
    return { hinge: h, tip, jamb, r, sweep: cross > 0 ? 1 : 0 };
  };
  if (leaves === 2) return [leaf(s, c, e.w / 2), leaf(t, c, e.w / 2)];
  return hinge === "end" ? [leaf(t, s, e.w)] : [leaf(s, t, e.w)];
}

/** Móveis cujo centro fica dentro da divisão (para os apagar com ela). Portas e janelas ficam: estão nas paredes. */
export function furnitureInside<E extends { type: string; x: number; y: number }>(els: E[], pts: Pt[]): E[] {
  return els.filter((e) => e.type === "movel" && pointInPolygon([e.x, e.y], pts));
}

/** Tempo (ms) a segurar o dedo dentro da divisão escolhida antes de a poder arrastar inteira. */
export const HOLD_TO_MOVE_MS = 350;
