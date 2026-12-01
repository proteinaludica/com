/** Folha e escala para exportar a planta em PDF (medidas em mm). */

export const A4 = { w: 297, h: 210 }; // horizontal
export const MARGIN = 10; // margem da folha
export const TITLE_H = 24; // faixa do título no fundo
export const COTA_BAND = 12; // espaço para as cotas gerais (em cima e à esquerda)

export type Orientation = "l" | "p";
export type PaperFit = { scale: number; fits: boolean; orientation: Orientation; pageW: number; pageH: number; drawW: number; drawH: number };

/** Área útil para o desenho numa folha com esta orientação. */
export function drawArea(o: Orientation): { pageW: number; pageH: number; drawW: number; drawH: number } {
  const pageW = o === "l" ? A4.w : A4.h;
  const pageH = o === "l" ? A4.h : A4.w;
  return { pageW, pageH, drawW: pageW - 2 * MARGIN - COTA_BAND, drawH: pageH - 2 * MARGIN - TITLE_H - COTA_BAND };
}

/** mm no papel por cada metro real, à escala 1:scale. */
export function mmPerMeter(scale: number): number {
  return 1000 / scale;
}

/** A planta (w × h metros) cabe numa A4 a esta escala? Escolhe a orientação que cabe (horizontal primeiro). */
export function fitA4(wM: number, hM: number, scale: number): PaperFit {
  const k = mmPerMeter(scale);
  const need = { w: wM * k, h: hM * k };
  for (const o of ["l", "p"] as Orientation[]) {
    const a = drawArea(o);
    if (need.w <= a.drawW + 1e-9 && need.h <= a.drawH + 1e-9) return { scale, fits: true, orientation: o, ...a };
  }
  const o: Orientation = wM >= hM ? "l" : "p";
  return { scale, fits: false, orientation: o, ...drawArea(o) };
}

/**
 * Escalas a oferecer. 1:50 só se couber em A4; 1:100 sempre.
 * Se nem a 1:100 couber, junta 1:200 (com aviso).
 */
export function scaleOptions(wM: number, hM: number): PaperFit[] {
  const s50 = fitA4(wM, hM, 50);
  const s100 = fitA4(wM, hM, 100);
  const out = [s50, s100];
  if (!s100.fits) out.push(fitA4(wM, hM, 200));
  return out;
}

/** Melhor escala que cabe (a mais detalhada). */
export function bestScale(wM: number, hM: number): number {
  const ok = scaleOptions(wM, hM).find((f) => f.fits);
  return ok ? ok.scale : 200;
}

/** Comprimento redondo para a barra de escala (em metros) que caiba em `maxMm`. */
export function scaleBarMeters(scale: number, maxMm = 60): number {
  const k = mmPerMeter(scale);
  for (const m of [10, 5, 4, 2, 1]) if (m * k <= maxMm) return m;
  return 1;
}
