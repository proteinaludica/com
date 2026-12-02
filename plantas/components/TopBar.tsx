"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "./Brand";

/**
 * Barra de cima: caminho (Renovação da casa / projeto / piso) e, à direita, controlos extra (ex.: versões no editor).
 * Tudo numa só linha: o caminho encolhe (corta com «…») para os controlos caberem.
 */
export function TopBar({ crumbs = [], children }: { crumbs?: { href?: string; label: string }[]; children?: ReactNode }) {
  return (
    <header className="glass mx-3 mt-3 flex min-h-[56px] items-center gap-3 rounded-[20px] px-4 py-2">
      <nav className="flex min-w-0 flex-1 items-center gap-x-2 overflow-hidden whitespace-nowrap">
        <Link href="/" className="flex shrink-0 items-center gap-2 text-[17px] font-bold tracking-tight">
          <LogoMark size={30} />
          Renovação da casa
        </Link>
        {crumbs.map((c, i) => (
          <span key={i} className={`flex min-w-0 items-center gap-2 text-mut ${i === crumbs.length - 1 ? "shrink" : "shrink-[2]"}`}>
            <span aria-hidden>/</span>
            {c.href ? (
              <Link href={c.href} className="truncate hover:text-ink">
                {c.label}
              </Link>
            ) : (
              <span className="truncate text-ink">{c.label}</span>
            )}
          </span>
        ))}
      </nav>
      {children && <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto">{children}</div>}
    </header>
  );
}
