"use client";
/**
 * PDF A4 à escala: uma folha por variante (desenho limpo, título, barra de escala),
 * depois o quadro de áreas (comparado com a original) e a lista «a confirmar».
 */
import { compareRooms, polygonArea } from "./geometry";
import { A4, COTA_BAND, MARGIN, TITLE_H, fitA4, mmPerMeter, scaleBarMeters } from "./geometry/paper";
import { planBounds, planSvg } from "./planSvg";
import { fmtNumber } from "./raster";
import type { TraceData } from "./trace";

export type PdfVariant = { name: string; data: TraceData; isOriginal: boolean };
export type PdfInput = {
  project: string;
  floor: string;
  scale: number;
  furniture: boolean;
  original: TraceData | null;
  variants: PdfVariant[];
};

const interior = (d: TraceData) => d.rooms.filter((r) => r.type !== "ext");
const total = (d: TraceData) => interior(d).reduce((s, r) => s + polygonArea(r.pts), 0);
const today = () => new Intl.DateTimeFormat("pt-PT", { day: "2-digit", month: "long", year: "numeric" }).format(new Date());

export function pdfFileName(input: Pick<PdfInput, "project" | "floor" | "scale">): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim();
  return `${clean(input.project)} - ${clean(input.floor)} - 1-${input.scale}.pdf`;
}

export async function buildPdf(input: PdfInput): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  await import("svg2pdf.js");
  const k = mmPerMeter(input.scale);
  const fonts = await loadFonts();
  let doc: import("jspdf").jsPDF | null = null;
  const newDoc = (o: "l" | "p") => {
    const d = new jsPDF({ orientation: o === "l" ? "landscape" : "portrait", unit: "mm", format: "a4" });
    addFonts(d, fonts);
    return d;
  };

  // ---------- Folhas das plantas ----------
  for (const v of input.variants) {
    const b = planBounds(v.data);
    const fit = fitA4(b.w, b.h, input.scale);
    const o = fit.orientation;
    if (!doc) doc = newDoc(o);
    else doc.addPage("a4", o === "l" ? "landscape" : "portrait");
    const pw = fit.pageW;
    const ph = fit.pageH;

    const changed =
      !v.isOriginal && input.original
        ? new Set(compareRooms(input.original.rooms, v.data.rooms).filter((c) => c.changed).map((c) => c.id))
        : undefined;
    const p = planSvg(v.data, { k, furniture: input.furniture, cotas: true, highlight: changed });
    // centrar o desenho na área disponível (o SVG já inclui a faixa das cotas)
    const areaW = pw - 2 * MARGIN;
    const areaH = ph - 2 * MARGIN - TITLE_H;
    const x = MARGIN + Math.max(0, (areaW - p.w) / 2);
    const y = MARGIN + Math.max(0, (areaH - p.h) / 2);
    await drawSvg(doc, p.svg, x, y, p.w, p.h);

    titleBlock(doc, pw, ph, input, v, b.w * k > areaW - COTA_BAND || b.h * k > areaH - COTA_BAND);
    if (changed?.size) {
      doc.setFontSize(8);
      doc.setTextColor(90);
      doc.text("A amarelo: divisões com área diferente da original.", MARGIN, ph - MARGIN - TITLE_H - 2);
      doc.setTextColor(0);
    }
  }
  if (!doc) doc = newDoc("p");

  // ---------- Quadro de áreas ----------
  areasTable(doc, input);

  // ---------- A confirmar ----------
  confirmList(doc, input);

  return doc.output("blob");
}

/** Tipo de letra embutido no PDF (o Helvetica de base não tem «²» nem «−»). */
export const PDF_FONT = "PlantasSans";
type Fonts = { regular: string; bold: string } | null;
let fontCache: Fonts = null;
let fontName = "helvetica";

async function loadFonts(): Promise<Fonts> {
  if (fontCache) return fontCache;
  try {
    const get = async (f: string) => {
      const r = await fetch(`/fonts/${f}`);
      if (!r.ok) throw new Error(f);
      const buf = new Uint8Array(await r.arrayBuffer());
      let s = "";
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(s);
    };
    const [regular, bold] = await Promise.all([get("LiberationSans-Regular.ttf"), get("LiberationSans-Bold.ttf")]);
    fontCache = { regular, bold };
  } catch {
    fontCache = null;
  }
  return fontCache;
}

function addFonts(doc: import("jspdf").jsPDF, f: Fonts) {
  fontName = "helvetica";
  if (!f) return;
  doc.addFileToVFS("LiberationSans-Regular.ttf", f.regular);
  doc.addFont("LiberationSans-Regular.ttf", PDF_FONT, "normal");
  doc.addFileToVFS("LiberationSans-Bold.ttf", f.bold);
  doc.addFont("LiberationSans-Bold.ttf", PDF_FONT, "bold");
  fontName = PDF_FONT;
  doc.setFont(PDF_FONT, "normal");
}

async function drawSvg(doc: import("jspdf").jsPDF, svg: string, x: number, y: number, w: number, h: number) {
  const holder = document.createElement("div");
  holder.style.cssText = "position:fixed;left:-10000px;top:0;width:10px;height:10px;overflow:hidden";
  holder.innerHTML = svg;
  document.body.appendChild(holder);
  try {
    const el = holder.querySelector("svg")!;
    await doc.svg(el, { x, y, width: w, height: h });
  } finally {
    holder.remove();
  }
}

function titleBlock(doc: import("jspdf").jsPDF, pw: number, ph: number, input: PdfInput, v: PdfVariant, overflow: boolean) {
  const top = ph - MARGIN - TITLE_H;
  doc.setDrawColor(27);
  doc.setLineWidth(0.4);
  doc.line(MARGIN, top, pw - MARGIN, top);

  doc.setFont(fontName, "bold");
  doc.setFontSize(13);
  doc.text(input.project, MARGIN, top + 7);
  doc.setFont(fontName, "normal");
  doc.setFontSize(10);
  doc.text(`${input.floor} · ${v.isOriginal ? "Original" : v.name}`, MARGIN, top + 13);
  doc.setFontSize(8);
  doc.setTextColor(90);
  doc.text(`Escala 1:${input.scale} em A4 · ${today()} · Imprimir a 100 % (tamanho real), sem «ajustar à página».`, MARGIN, top + 19);
  if (overflow) doc.text("Atenção: o desenho é maior do que a folha a esta escala.", MARGIN, top + 23);
  doc.setTextColor(0);

  // Área útil
  const tot = total(v.data);
  doc.setFont(fontName, "bold");
  doc.setFontSize(12);
  doc.text(`${fmtNumber(tot, 2)} m²`, pw - MARGIN, top + 8, { align: "right" });
  doc.setFont(fontName, "normal");
  doc.setFontSize(8);
  doc.text("área útil (sem varandas)", pw - MARGIN, top + 12.5, { align: "right" });

  // Barra de escala
  const m = scaleBarMeters(input.scale, 50);
  const len = m * mmPerMeter(input.scale);
  const bx = pw - MARGIN - len;
  const by = top + 18;
  doc.setLineWidth(0.25);
  for (let i = 0; i < m; i++) {
    const seg = len / m;
    if (i % 2 === 0) doc.rect(bx + i * seg, by, seg, 1.4, "F");
    else doc.rect(bx + i * seg, by, seg, 1.4, "S");
  }
  doc.setFontSize(7);
  doc.text("0", bx, by + 4.5, { align: "center" });
  doc.text(`${m} m`, bx + len, by + 4.5, { align: "center" });
}

function areasTable(doc: import("jspdf").jsPDF, input: PdfInput) {
  doc.addPage("a4", "portrait");
  const pw = A4.h;
  const ph = A4.w;
  const base = input.original;
  const cols = input.variants.filter((v) => !(v.isOriginal && base));
  // linhas: divisões da original, depois as novas de cada variante
  const rows: { id: string; name: string; ext: boolean }[] = [];
  const seen = new Set<string>();
  for (const d of [base, ...cols.map((c) => c.data)].filter(Boolean) as TraceData[])
    for (const r of d.rooms)
      if (!seen.has(r.id)) {
        seen.add(r.id);
        rows.push({ id: r.id, name: r.name, ext: r.type === "ext" });
      }
  rows.sort((a, b) => Number(a.ext) - Number(b.ext));

  const headers = [base ? "Original" : null, ...cols.map((c) => (c.isOriginal ? "Original" : c.name))].filter(Boolean) as string[];
  const datas = [base, ...cols.map((c) => c.data)].filter(Boolean) as TraceData[];
  const area = (d: TraceData, id: string) => {
    const r = d.rooms.find((q) => q.id === id);
    return r ? polygonArea(r.pts) : null;
  };

  const nameW = 62;
  const colW = Math.min(30, (pw - 2 * MARGIN - nameW) / Math.max(1, headers.length));
  let y = MARGIN + 8;
  const header = () => {
    doc.setFont(fontName, "bold");
    doc.setFontSize(14);
    doc.text(`Quadro de áreas — ${input.project}`, MARGIN, y);
    y += 6;
    doc.setFont(fontName, "normal");
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(`${input.floor} · m², faces interiores (sem paredes). A amarelo: diferente da original.`, MARGIN, y);
    doc.setTextColor(0);
    y += 8;
    doc.setFont(fontName, "bold");
    doc.setFontSize(9);
    doc.text("Divisão", MARGIN, y);
    headers.forEach((h, i) => doc.text(h.length > 14 ? h.slice(0, 13) + "…" : h, MARGIN + nameW + colW * (i + 1) - 1, y, { align: "right" }));
    y += 2;
    doc.setLineWidth(0.4);
    doc.line(MARGIN, y, MARGIN + nameW + colW * headers.length, y);
    y += 5;
    doc.setFont(fontName, "normal");
  };
  header();

  const rowH = 6;
  for (const r of rows) {
    if (y > ph - MARGIN - 20) {
      doc.addPage("a4", "portrait");
      y = MARGIN + 8;
      header();
    }
    const a0 = base ? area(base, r.id) : null;
    doc.setTextColor(r.ext ? 110 : 0);
    doc.text(r.name, MARGIN, y);
    datas.forEach((d, i) => {
      const a = area(d, r.id);
      const xR = MARGIN + nameW + colW * (i + 1) - 1;
      const diff = base && i > 0 && (a == null ? a0 != null : a0 == null || Math.abs(a - a0) > 0.005);
      if (diff) {
        doc.setFillColor(255, 230, 128);
        doc.rect(xR - colW + 2, y - 4, colW - 1, rowH - 0.6, "F");
      }
      doc.text(a == null ? "—" : fmtNumber(a, 2), xR, y, { align: "right" });
    });
    doc.setTextColor(0);
    y += rowH;
  }
  doc.setLineWidth(0.4);
  doc.line(MARGIN, y - 4, MARGIN + nameW + colW * headers.length, y - 4);
  y += 1;
  doc.setFont(fontName, "bold");
  doc.text("Total útil", MARGIN, y);
  datas.forEach((d, i) => doc.text(fmtNumber(total(d), 2), MARGIN + nameW + colW * (i + 1) - 1, y, { align: "right" }));
  if (base && datas.length > 1) {
    y += rowH;
    doc.setFont(fontName, "normal");
    doc.text("Diferença", MARGIN, y);
    const t0 = total(base);
    datas.forEach((d, i) => {
      if (i === 0) return;
      const dv = total(d) - t0;
      doc.text(`${dv >= 0 ? "+" : "−"}${fmtNumber(Math.abs(dv), 2)}`, MARGIN + nameW + colW * (i + 1) - 1, y, { align: "right" });
    });
  }
  doc.setFont(fontName, "normal");
}

function confirmList(doc: import("jspdf").jsPDF, input: PdfInput) {
  const items: string[] = [];
  const seen = new Set<string>();
  for (const v of input.variants)
    for (const e of v.data.els)
      if (e.confirm) {
        const t = `${e.label}${input.variants.length > 1 ? ` (${v.isOriginal ? "Original" : v.name})` : ""}`;
        if (!seen.has(e.label)) {
          seen.add(e.label);
          items.push(t);
        }
      }
  doc.addPage("a4", "portrait");
  let y = MARGIN + 8;
  doc.setFont(fontName, "bold");
  doc.setFontSize(14);
  doc.text("A confirmar na visita", MARGIN, y);
  y += 9;
  doc.setFont(fontName, "normal");
  doc.setFontSize(10);
  if (!items.length) {
    doc.text("Nada marcado. No editor, abre uma porta ou janela e marca «A confirmar na visita».", MARGIN, y);
  }
  for (const t of items) {
    doc.rect(MARGIN, y - 3.5, 4, 4, "S");
    doc.text(t, MARGIN + 7, y);
    y += 8;
    if (y > A4.w - MARGIN) {
      doc.addPage("a4", "portrait");
      y = MARGIN + 8;
    }
  }
  y += 6;
  doc.setTextColor(90);
  doc.setFontSize(9);
  doc.text("Notas:", MARGIN, y);
  doc.setDrawColor(180);
  for (let i = 1; i <= 8 && y + i * 9 < A4.w - MARGIN; i++) doc.line(MARGIN, y + i * 9, A4.h - MARGIN, y + i * 9);
  doc.setTextColor(0);
}

/** PNG do desenho limpo (fundo branco). `pxPerMm` 8 ≈ 200 ppp. */
export async function svgToPng(svg: string, wMm: number, hMm: number, pxPerMm = 8): Promise<Blob> {
  const W = Math.round(wMm * pxPerMm);
  const H = Math.round(hMm * pxPerMm);
  const sized = svg.replace(/width="[^"]+mm" height="[^"]+mm"/, `width="${W}" height="${H}"`);
  const url = URL.createObjectURL(new Blob([sized], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error("Não foi possível desenhar a imagem."));
      img.src = url;
    });
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(img, 0, 0, W, H);
    return await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("PNG vazio"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
