import { describe, expect, it } from "vitest";
import { fileKind, fitWithin, isLowRes, parsePtNumber, pdfRenderScale, MAX_LONG_SIDE } from "./raster";

describe("isLowRes", () => {
  it("avisa abaixo de 2000 px no lado maior", () => {
    expect(isLowRes(1920, 1080)).toBe(true);
    expect(isLowRes(1080, 1999)).toBe(true);
    expect(isLowRes(2000, 900)).toBe(false);
    expect(isLowRes(800, 3200)).toBe(false);
  });
});

describe("pdfRenderScale", () => {
  it("leva uma página A4 (595 × 842 pt) a 3000 px no lado maior", () => {
    const k = pdfRenderScale(595, 842);
    expect(Math.round(842 * k)).toBe(3000);
  });
  it("funciona em páginas deitadas", () => {
    const k = pdfRenderScale(1191, 842);
    expect(Math.round(1191 * k)).toBe(3000);
  });
  it("nunca passa do limite máximo", () => {
    const k = pdfRenderScale(595, 842, 20000);
    expect(Math.round(842 * k)).toBe(MAX_LONG_SIDE);
  });
  it("nunca fica abaixo de 3000 px", () => {
    const k = pdfRenderScale(595, 842, 1000);
    expect(Math.round(842 * k)).toBe(3000);
  });
});

describe("fitWithin", () => {
  it("reduz mantendo a proporção", () => {
    expect(fitWithin(4000, 2000, 480)).toEqual({ w: 480, h: 240 });
  });
  it("não aumenta imagens pequenas", () => {
    expect(fitWithin(300, 200, 480)).toEqual({ w: 300, h: 200 });
  });
});

describe("fileKind", () => {
  it("reconhece os formatos aceites", () => {
    expect(fileKind("planta.PDF", "")).toBe("pdf");
    expect(fileKind("a.png", "image/png")).toBe("png");
    expect(fileKind("foto.jpeg", "")).toBe("jpg");
    expect(fileKind("x.heic", "image/heic")).toBeNull();
  });
});

describe("parsePtNumber", () => {
  it("lê números escritos à portuguesa", () => {
    expect(parsePtNumber("4,96")).toBe(4.96);
    expect(parsePtNumber("700 000")).toBe(700000);
    expect(parsePtNumber("700.000")).toBe(700000);
    expect(parsePtNumber("700.000,50 €")).toBe(700000.5);
    expect(parsePtNumber("")).toBeNull();
    expect(parsePtNumber("abc")).toBeNull();
  });
});
