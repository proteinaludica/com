"use client";

import { fitWithin, pdfRenderScale, THUMB_LONG_SIDE } from "./raster";
import type { PDFDocumentProxy } from "pdfjs-dist";

export type Raster = { blob: Blob; w: number; h: number };

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

async function pdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
}

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const lib = await pdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  return lib.getDocument({ data }).promise;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Não foi possível gerar a imagem."))), type, quality);
  });
}

/** Desenha uma página do PDF. `longSide` = píxeis no lado maior (para pré-visualizações). */
export async function renderPdfPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  opts: { longSide?: number; preview?: boolean } = {},
): Promise<Raster> {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = opts.preview
    ? (opts.longSide ?? 240) / Math.max(base.width, base.height)
    : pdfRenderScale(base.width, base.height, opts.longSide);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("O browser não deixou desenhar a página.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  const blob = await canvasToBlob(canvas, opts.preview ? "image/jpeg" : "image/png", opts.preview ? 0.8 : undefined);
  const out = { blob, w: canvas.width, h: canvas.height };
  canvas.width = canvas.height = 0;
  page.cleanup();
  return out;
}

export async function imageSize(file: Blob): Promise<{ w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const size = { w: bmp.width, h: bmp.height };
  bmp.close();
  return size;
}

/** Miniatura JPEG para a lista de projetos. */
export async function makeThumb(file: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const { w, h } = fitWithin(bmp.width, bmp.height, THUMB_LONG_SIDE);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("O browser não deixou criar a miniatura.");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return canvasToBlob(canvas, "image/jpeg", 0.82);
}
