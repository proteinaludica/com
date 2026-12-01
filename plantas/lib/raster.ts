/** Regras de resolução das plantas importadas (funções puras, testadas). */

/** Abaixo disto, no lado maior, a planta é considerada de baixa resolução. */
export const LOW_RES_LONG_SIDE = 2000;
/** Os PDFs são rasterizados com pelo menos isto no lado maior. */
export const PDF_MIN_LONG_SIDE = 3000;
/** Limite superior para não rebentar a memória do telemóvel (cerca de 48 MP). */
export const MAX_LONG_SIDE = 8000;
/** Lado maior da miniatura. */
export const THUMB_LONG_SIDE = 480;

export function longSide(w: number, h: number): number {
  return Math.max(w, h);
}

export function isLowRes(w: number, h: number): boolean {
  return longSide(w, h) < LOW_RES_LONG_SIDE;
}

/**
 * Escala a aplicar a uma página de PDF (medida em pontos, escala 1) para que o lado maior
 * fique com `target` píxeis, sem passar de MAX_LONG_SIDE.
 */
export function pdfRenderScale(pageW: number, pageH: number, target = PDF_MIN_LONG_SIDE): number {
  const long = longSide(pageW, pageH);
  if (!(long > 0)) throw new Error("Página sem dimensões");
  const wanted = Math.min(Math.max(target, PDF_MIN_LONG_SIDE), MAX_LONG_SIDE);
  return wanted / long;
}

/** Dimensões de uma versão reduzida, mantendo a proporção; nunca aumenta. */
export function fitWithin(w: number, h: number, maxLong: number): { w: number; h: number } {
  const long = longSide(w, h);
  if (long <= maxLong) return { w, h };
  const k = maxLong / long;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export type FileKind = "png" | "jpg" | "pdf";

export function fileKind(name: string, mime: string): FileKind | null {
  const n = name.toLowerCase();
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (mime === "image/png" || n.endsWith(".png")) return "png";
  if (mime === "image/jpeg" || n.endsWith(".jpg") || n.endsWith(".jpeg")) return "jpg";
  return null;
}

/** Formata metros, área ou dinheiro em português de Portugal. */
export function fmtNumber(v: number, decimals = 2): string {
  return new Intl.NumberFormat("pt-PT", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
}

export function fmtEur(v: number): string {
  return new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(v);
}

/** Lê um número escrito à portuguesa ("700 000", "4,96", "700.000,50"). Devolve null se vazio ou inválido. */
export function parsePtNumber(s: string): number | null {
  const t = s.trim().replace(/\s|€/g, "");
  if (!t) return null;
  let norm = t;
  if (t.includes(",")) norm = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) norm = t.replace(/\./g, "");
  const v = Number(norm);
  return Number.isFinite(v) ? v : null;
}
