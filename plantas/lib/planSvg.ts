/**
 * Desenho limpo da planta em SVG (texto), em mm à escala pedida.
 * Serve para o ecrã (comparar), para PNG e para o PDF.
 */
import { bbox, doorLeaves, labelPoint, pointInPolygon, polygonArea, type Pt } from "./geometry";
import { COTA_BAND } from "./geometry/paper";
import { fmtNumber } from "./raster";
import { drawSym, pieceSize, type El, type TraceData } from "./trace";

export type PlanSvgOpts = {
  /** mm por metro (1:100 → 10; 1:50 → 20). */
  k?: number;
  furniture?: boolean;
  cotas?: boolean;
  /** divisões a destacar (amarelo) */
  highlight?: Set<string>;
};

export type PlanSvg = { svg: string; w: number; h: number; bounds: ReturnType<typeof bbox> };

const FONT = "PlantasSans, Helvetica, Arial, sans-serif"; // PlantasSans = tipo de letra embutido no PDF
const INK = "#1b1c1e";
const WALL_D = 0.24; // profundidade (m) do recorte das aberturas na parede

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Limites do desenho (divisões e elementos), em metros. */
export function planBounds(d: TraceData): ReturnType<typeof bbox> {
  const pts: Pt[] = d.rooms.flatMap((r) => r.pts);
  for (const e of d.els) {
    const z = e.type === "movel" ? pieceSize(e) : e.ori === "h" ? { w: e.w, h: WALL_D } : { w: WALL_D, h: e.w };
    pts.push([e.x - z.w / 2, e.y - z.h / 2], [e.x + z.w / 2, e.y + z.h / 2]);
  }
  if (!pts.length) return { x0: 0, y0: 0, x1: 1, y1: 1, w: 1, h: 1 };
  return bbox(pts);
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();

export function planSvg(d: TraceData, o: PlanSvgOpts = {}): PlanSvg {
  const k = o.k ?? 10;
  const cotas = o.cotas ?? true;
  const b = planBounds(d);
  const off = cotas ? COTA_BAND : 1;
  const W = off + b.w * k + 1;
  const H = off + b.h * k + 1;
  const X = (x: number) => off + (x - b.x0) * k;
  const Y = (y: number) => off + (y - b.y0) * k;
  const sw = 0.35; // traço das paredes (mm)
  const out: string[] = [];

  // Divisões
  for (const r of d.rooms) {
    const pts = r.pts.map(([x, y]) => `${n(X(x))},${n(Y(y))}`).join(" ");
    const fill = o.highlight?.has(r.id) ? "#ffe680" : r.type === "ext" ? "#efefec" : "#ffffff";
    out.push(`<polygon points="${pts}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="miter"/>`);
  }

  // Móveis (por baixo das aberturas e dos nomes)
  if (o.furniture ?? true) {
    for (const e of d.els.filter((q) => q.type === "movel")) out.push(pieceSvg(e, X, Y, k));
  }

  // Aberturas e outros elementos
  for (const e of d.els.filter((q) => q.type !== "movel")) out.push(openingSvg(e, X, Y, k, e.swing ?? swingSide(e, d)));

  // Nomes, áreas e medidas
  for (const r of d.rooms) {
    const rb = bbox(r.pts);
    const [lx, ly] = labelPoint(r.pts);
    const area = polygonArea(r.pts);
    const wMm = rb.w * k;
    const hMm = rb.h * k;
    const fs = Math.max(1.6, Math.min(2.6, k * 0.26));
    const lines: { t: string; fs: number; bold?: boolean; fill?: string }[] = [];
    const nameFs = Math.min(fs, (wMm - 1.5) / (r.name.length * 0.58));
    if (nameFs >= 1.3 && hMm > nameFs * 2.6) lines.push({ t: r.name, fs: nameFs, bold: true });
    const at = `${fmtNumber(area, 2)} m²`;
    if (wMm > at.length * fs * 0.5 + 2 && hMm > fs * 1.4) lines.push({ t: at, fs: fs * 0.88 });
    if (r.pts.length === 4) {
      const dt = `${fmtNumber(rb.w, 2)} × ${fmtNumber(rb.h, 2)}`;
      if (wMm > dt.length * fs * 0.45 + 2 && hMm > fs * 4.2) lines.push({ t: dt, fs: fs * 0.72, fill: "#555" });
    }
    const total = lines.reduce((s, l) => s + l.fs * 1.2, 0);
    let y = Y(ly) - total / 2;
    for (const l of lines) {
      y += l.fs * 1.2;
      out.push(
        `<text x="${n(X(lx))}" y="${n(y - l.fs * 0.25)}" text-anchor="middle" font-family="${FONT}" font-size="${n(l.fs)}"${
          l.bold ? ' font-weight="bold"' : ""
        } fill="${l.fill ?? INK}">${esc(l.t)}</text>`,
      );
    }
  }

  // Cotas gerais (largura em cima, altura à esquerda)
  if (cotas && d.rooms.length) {
    const rb = bbox(d.rooms.flatMap((r) => r.pts));
    const yC = COTA_BAND - 5;
    const xC = COTA_BAND - 5;
    const t = 1.2;
    const cw = `stroke="${INK}" stroke-width="0.2"`;
    out.push(`<line x1="${n(X(rb.x0))}" y1="${yC}" x2="${n(X(rb.x1))}" y2="${yC}" ${cw}/>`);
    for (const x of [rb.x0, rb.x1])
      out.push(
        `<line x1="${n(X(x) - t)}" y1="${yC + t}" x2="${n(X(x) + t)}" y2="${yC - t}" ${cw}/>`,
        `<line x1="${n(X(x))}" y1="${yC - 2.5}" x2="${n(X(x))}" y2="${COTA_BAND - 1}" ${cw}/>`,
      );
    out.push(
      `<text x="${n((X(rb.x0) + X(rb.x1)) / 2)}" y="${yC - 1.2}" text-anchor="middle" font-family="${FONT}" font-size="2.2" fill="${INK}">${fmtNumber(rb.w, 2)} m</text>`,
    );
    out.push(`<line x1="${xC}" y1="${n(Y(rb.y0))}" x2="${xC}" y2="${n(Y(rb.y1))}" ${cw}/>`);
    for (const y of [rb.y0, rb.y1])
      out.push(
        `<line x1="${xC - t}" y1="${n(Y(y) + t)}" x2="${xC + t}" y2="${n(Y(y) - t)}" ${cw}/>`,
        `<line x1="${xC - 2.5}" y1="${n(Y(y))}" x2="${COTA_BAND - 1}" y2="${n(Y(y))}" ${cw}/>`,
      );
    const my = (Y(rb.y0) + Y(rb.y1)) / 2;
    out.push(
      `<text x="${xC - 1.2}" y="${n(my)}" text-anchor="middle" font-family="${FONT}" font-size="2.2" fill="${INK}" transform="rotate(-90 ${xC - 1.2} ${n(my)})">${fmtNumber(rb.h, 2)} m</text>`,
    );
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${n(W)}mm" height="${n(H)}mm" viewBox="0 0 ${n(W)} ${n(H)}">${out.join("")}</svg>`;
  return { svg, w: W, h: H, bounds: b };
}

/** Para que lado abre a porta: +1 (para baixo/direita) ou −1. Prefere abrir para dentro de uma divisão interior. */
export function swingSide(e: El, d: TraceData): 1 | -1 {
  const off = Math.max(0.3, e.w * 0.5);
  const test = (s: 1 | -1): number => {
    const p: Pt = e.ori === "h" ? [e.x, e.y + s * off] : [e.x + s * off, e.y];
    const r = d.rooms.find((q) => pointInPolygon(p, q.pts));
    if (!r) return 0;
    return r.type === "ext" ? 1 : r.type === "circ" ? 2 : 3; // abre de preferência para dentro dos compartimentos
  };
  return test(1) >= test(-1) ? 1 : -1;
}

function openingSvg(e: El, X: (x: number) => number, Y: (y: number) => number, k: number, side: 1 | -1 = 1): string {
  const h = e.ori === "h";
  const L = e.w * k; // comprimento ao longo da parede
  const D = (e.type === "pilar" || e.type === "courette" ? (e.d ?? e.w) : WALL_D) * k;
  const cx = X(e.x);
  const cy = Y(e.y);
  const w = h ? L : D;
  const hh = h ? D : L;
  const x0 = cx - w / 2;
  const y0 = cy - hh / 2;
  const s = `stroke="${INK}" stroke-width="0.2" fill="none"`;
  const blank = `<rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(hh)}" fill="#ffffff" stroke="none"/>`;
  const jambs = h
    ? `<line x1="${n(x0)}" y1="${n(y0)}" x2="${n(x0)}" y2="${n(y0 + hh)}" ${s}/><line x1="${n(x0 + w)}" y1="${n(y0)}" x2="${n(x0 + w)}" y2="${n(y0 + hh)}" ${s}/>`
    : `<line x1="${n(x0)}" y1="${n(y0)}" x2="${n(x0 + w)}" y2="${n(y0)}" ${s}/><line x1="${n(x0)}" y1="${n(y0 + hh)}" x2="${n(x0 + w)}" y2="${n(y0 + hh)}" ${s}/>`;
  switch (e.type) {
    case "pilar":
      return `<rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(hh)}" fill="${INK}"/>`;
    case "courette":
      return `<rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(hh)}" fill="#ffffff" stroke="${INK}" stroke-width="0.3"/><line x1="${n(x0)}" y1="${n(y0)}" x2="${n(x0 + w)}" y2="${n(y0 + hh)}" ${s}/><line x1="${n(x0 + w)}" y1="${n(y0)}" x2="${n(x0)}" y2="${n(y0 + hh)}" ${s}/>`;
    case "janela": {
      const inner = h
        ? `<line x1="${n(x0)}" y1="${n(cy - hh * 0.12)}" x2="${n(x0 + w)}" y2="${n(cy - hh * 0.12)}" ${s}/><line x1="${n(x0)}" y1="${n(cy + hh * 0.12)}" x2="${n(x0 + w)}" y2="${n(cy + hh * 0.12)}" ${s}/>`
        : `<line x1="${n(cx - w * 0.12)}" y1="${n(y0)}" x2="${n(cx - w * 0.12)}" y2="${n(y0 + hh)}" ${s}/><line x1="${n(cx + w * 0.12)}" y1="${n(y0)}" x2="${n(cx + w * 0.12)}" y2="${n(y0 + hh)}" ${s}/>`;
      return blank + jambs + inner;
    }
    case "correr": {
      // duas folhas sobrepostas
      const inner = h
        ? `<line x1="${n(x0)}" y1="${n(cy - hh * 0.12)}" x2="${n(x0 + w * 0.58)}" y2="${n(cy - hh * 0.12)}" stroke="${INK}" stroke-width="0.35"/><line x1="${n(x0 + w * 0.42)}" y1="${n(cy + hh * 0.12)}" x2="${n(x0 + w)}" y2="${n(cy + hh * 0.12)}" stroke="${INK}" stroke-width="0.35"/>`
        : `<line x1="${n(cx - w * 0.12)}" y1="${n(y0)}" x2="${n(cx - w * 0.12)}" y2="${n(y0 + hh * 0.58)}" stroke="${INK}" stroke-width="0.35"/><line x1="${n(cx + w * 0.12)}" y1="${n(y0 + hh * 0.42)}" x2="${n(cx + w * 0.12)}" y2="${n(y0 + hh)}" stroke="${INK}" stroke-width="0.35"/>`;
      return blank + jambs + inner;
    }
    case "vao":
      return blank + jambs;
    default: {
      // porta de batente: folha + arco de abertura
      // folha(s) abertas a 90° + arco tracejado até ao batente
      const leaf = doorLeaves(e, side, e.hinge ?? "start", e.leaves ?? 1)
        .map(
          (l) =>
            `<line x1="${n(X(l.hinge[0]))}" y1="${n(Y(l.hinge[1]))}" x2="${n(X(l.tip[0]))}" y2="${n(Y(l.tip[1]))}" stroke="${INK}" stroke-width="0.3"/>` +
            `<path d="M ${n(X(l.tip[0]))} ${n(Y(l.tip[1]))} A ${n(l.r * k)} ${n(l.r * k)} 0 0 ${l.sweep} ${n(X(l.jamb[0]))} ${n(Y(l.jamb[1]))}" ${s} stroke-dasharray="0.8 0.6"/>`,
        )
        .join("");
      return blank + jambs + leaf;
    }
  }
}

function pieceSvg(e: El, X: (x: number) => number, Y: (y: number) => number, k: number): string {
  const z = pieceSize(e);
  const w = z.w * k;
  const h = z.h * k;
  const x0 = X(e.x) - w / 2;
  const y0 = Y(e.y) - h / 2;
  const stroke = `stroke="#6b6f76" stroke-width="0.18"`;
  let s = `<rect x="${n(x0)}" y="${n(y0)}" width="${n(w)}" height="${n(h)}" fill="#ffffff" ${stroke}/>`;
  const sym = drawSym(e.sym);
  if (sym.startsWith("cama") || sym.startsWith("sofa")) {
    const t = sym.startsWith("cama") ? 0.15 : 0.25;
    const rot = (e.rot ?? 0) % 4;
    if (rot === 0) s += `<line x1="${n(x0)}" y1="${n(y0 + h * t)}" x2="${n(x0 + w)}" y2="${n(y0 + h * t)}" ${stroke}/>`;
    if (rot === 1) s += `<line x1="${n(x0 + w * (1 - t))}" y1="${n(y0)}" x2="${n(x0 + w * (1 - t))}" y2="${n(y0 + h)}" ${stroke}/>`;
    if (rot === 2) s += `<line x1="${n(x0)}" y1="${n(y0 + h * (1 - t))}" x2="${n(x0 + w)}" y2="${n(y0 + h * (1 - t))}" ${stroke}/>`;
    if (rot === 3) s += `<line x1="${n(x0 + w * t)}" y1="${n(y0)}" x2="${n(x0 + w * t)}" y2="${n(y0 + h)}" ${stroke}/>`;
  }
  if (["lava_loica", "lavatorio", "sanita", "bide", "maquina_lavar"].includes(sym))
    s += `<ellipse cx="${n(x0 + w / 2)}" cy="${n(y0 + h / 2)}" rx="${n(w * 0.32)}" ry="${n(h * 0.32)}" fill="none" ${stroke}/>`;
  if (sym === "duche" || sym === "roupeiro" || sym === "frigorifico")
    s += `<line x1="${n(x0)}" y1="${n(y0)}" x2="${n(x0 + w)}" y2="${n(y0 + h)}" ${stroke}/>`;
  const fs = Math.min(1.5, h * 0.3);
  if (w > e.label.length * fs * 0.5 + 1 && h > fs * 1.6)
    s += `<text x="${n(x0 + w / 2)}" y="${n(y0 + h / 2 + fs * 0.35)}" text-anchor="middle" font-family="${FONT}" font-size="${n(fs)}" fill="#6b6f76">${esc(e.label)}</text>`;
  return s;
}
