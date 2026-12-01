/** Vista de zoom/pan: ecrã = imagem × scale + (tx, ty). Funções puras. */
export type View = { scale: number; tx: number; ty: number };

export const MAX_SCALE = 8;

/** Vista que mostra a imagem inteira, centrada, com margem. */
export function fitView(imgW: number, imgH: number, boxW: number, boxH: number, margin = 0.95): View {
  const scale = Math.min(boxW / imgW, boxH / imgH) * margin;
  return { scale, tx: (boxW - imgW * scale) / 2, ty: (boxH - imgH * scale) / 2 };
}

export function clampScale(s: number, minScale: number): number {
  return Math.min(MAX_SCALE, Math.max(minScale, s));
}

/** Zoom mantendo fixo o ponto do ecrã (px, py). */
export function zoomAt(v: View, factor: number, px: number, py: number, minScale: number): View {
  const scale = clampScale(v.scale * factor, minScale);
  const k = scale / v.scale;
  return { scale, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k };
}

export function panBy(v: View, dx: number, dy: number): View {
  return { ...v, tx: v.tx + dx, ty: v.ty + dy };
}

/** Converte um ponto do ecrã para coordenadas da imagem (píxeis). */
export function screenToImage(v: View, px: number, py: number): { x: number; y: number } {
  return { x: (px - v.tx) / v.scale, y: (py - v.ty) / v.scale };
}
