import Link from "next/link";

/** Cores da marca HomeArch: azul-planta (como as plantas de arquiteto antigas). */
export const BRAND = { tile: "#E3ECFB", ink: "#1D5FD6", deep: "#0B2E6F" };

/** O «H de paredes»: duas paredes, uma parede a meio com a abertura e o arco de uma porta. */
export function LogoMark({ size = 40, shadow = false, className = "" }: { size?: number; shadow?: boolean; className?: string }) {
  const thick = size < 48 ? 12 : 10;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      aria-hidden="true"
      className={className}
      style={shadow ? { filter: "drop-shadow(0 12px 22px rgba(29,95,214,.25))" } : undefined}
    >
      <rect width="128" height="128" rx="30" fill={BRAND.tile} />
      <path d="M36 28v72M92 28v72M36 64h20M76 64h16" fill="none" stroke={BRAND.ink} strokeWidth={thick} strokeLinecap="round" />
      <path d="M56 64V44a20 20 0 0 1 20 20" fill="none" stroke={BRAND.ink} strokeWidth={4} strokeLinecap="round" />
    </svg>
  );
}

/** Logo + nome + frase + assinatura, tudo alinhado ao lado do ícone. */
export function Lockup({ size = 84 }: { size?: number }) {
  return (
    <div className="flex items-center gap-4">
      <LogoMark size={size} shadow />
      <div className="flex min-w-0 flex-col gap-1.5 leading-none">
        <span className="text-[34px] font-extrabold tracking-[-0.03em] sm:text-[40px]" style={{ color: "var(--ink)" }}>
          HomeArch
        </span>
        <span className="text-[15px] text-mut sm:text-[16px]">Interactive floor plan editor</span>
        <span className="mt-1 text-[11px] font-semibold uppercase tracking-[0.32em] text-mut/80">Armas Ornelas</span>
      </div>
    </div>
  );
}

/** Botão do logo nas barras de cima (editor e 3D): volta ao início. */
export function BrandLink() {
  return (
    <Link href="/" aria-label="HomeArch — início" className="flex-none rounded-[11px] transition active:scale-95">
      <LogoMark size={40} />
    </Link>
  );
}
