/*
 * Texturas do chão geradas no próprio aparelho (sem descarregar imagens): soalho, mosaico, pedra e deck.
 * Cada textura cobre `size` metros; as coordenadas UV do chão estão em metros, por isso repeat = 1 / size.
 */
import * as THREE from "three";

export type Material = "wood" | "tile" | "stone" | "deck";

const PX = 1024; // resolução de cada textura

function rand(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function wood(ctx: CanvasRenderingContext2D) {
  // 2,4 m × 2,4 m: réguas de 15 cm × 1,2 m desencontradas, com veio
  const r = rand(7);
  const rows = 16;
  const h = PX / rows;
  const base = ["#C9A06B", "#C29763", "#CFA874", "#BE915C", "#D2AC7A"];
  for (let i = 0; i < rows; i++) {
    const off = r() * PX * 0.5;
    for (let x = -off; x < PX; x += PX / 2) {
      const c = base[Math.floor(r() * base.length)];
      ctx.fillStyle = c;
      ctx.fillRect(x, i * h, PX / 2, h);
      // veio
      for (let g = 0; g < 7; g++) {
        ctx.strokeStyle = shade(c, 0.86 + r() * 0.08);
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1 + r() * 1.5;
        ctx.beginPath();
        const y0 = i * h + r() * h;
        ctx.moveTo(x, y0);
        for (let s = 1; s <= 8; s++) ctx.lineTo(x + (s * PX) / 16, y0 + (r() - 0.5) * h * 0.25);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // junta entre réguas
      ctx.fillStyle = "rgba(70,45,20,.35)";
      ctx.fillRect(x, i * h, 2, h);
    }
    ctx.fillStyle = "rgba(70,45,20,.3)";
    ctx.fillRect(0, i * h, PX, 1.5);
  }
}

function tiles(ctx: CanvasRenderingContext2D, n: number, colors: string[], grout: string, seed: number) {
  const r = rand(seed);
  const s = PX / n;
  ctx.fillStyle = grout;
  ctx.fillRect(0, 0, PX, PX);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const c = colors[Math.floor(r() * colors.length)];
      const g = ctx.createLinearGradient(i * s, j * s, (i + 1) * s, (j + 1) * s);
      g.addColorStop(0, shade(c, 1.03));
      g.addColorStop(1, shade(c, 0.97));
      ctx.fillStyle = g;
      ctx.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      // manchas suaves (pedra) / reflexo (mosaico)
      for (let k = 0; k < 6; k++) {
        ctx.fillStyle = `rgba(255,255,255,${0.04 + r() * 0.05})`;
        ctx.beginPath();
        ctx.ellipse(i * s + r() * s, j * s + r() * s, s * (0.1 + r() * 0.2), s * (0.05 + r() * 0.1), r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
}

function deck(ctx: CanvasRenderingContext2D) {
  const r = rand(11);
  const rows = 14;
  const h = PX / rows;
  for (let i = 0; i < rows; i++) {
    ctx.fillStyle = ["#9C8468", "#947C60", "#A28A6E"][i % 3];
    ctx.fillRect(0, i * h, PX, h - 3);
    ctx.fillStyle = "#5E4D3B";
    ctx.fillRect(0, i * h + h - 3, PX, 3);
    for (let g = 0; g < 5; g++) {
      ctx.strokeStyle = "rgba(60,45,30,.25)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const y0 = i * h + r() * (h - 4);
      ctx.moveTo(0, y0);
      ctx.lineTo(PX, y0 + (r() - 0.5) * 4);
      ctx.stroke();
    }
  }
}

const SIZE: Record<Material, number> = { wood: 2.4, tile: 1.2, stone: 1.2, deck: 2.1 };

const cache = new Map<Material, THREE.CanvasTexture>();

export function floorTexture(m: Material, anisotropy = 8): THREE.CanvasTexture {
  const hit = cache.get(m);
  if (hit) return hit;
  const cv = document.createElement("canvas");
  cv.width = PX;
  cv.height = PX;
  const ctx = cv.getContext("2d")!;
  if (m === "wood") wood(ctx);
  else if (m === "tile") tiles(ctx, 4, ["#DCE3E8", "#D5DDE3", "#E1E7EB"], "#B7C1CA", 3);
  else if (m === "stone") tiles(ctx, 2, ["#D9D0C2", "#D1C7B7", "#DED6CA"], "#B5AA99", 5);
  else deck(ctx);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / SIZE[m], 1 / SIZE[m]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  cache.set(m, t);
  return t;
}
