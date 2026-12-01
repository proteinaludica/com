"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/supabase/client";
import { signedUrls, thumbPathFor } from "@/lib/storage";
import { fmtEur } from "@/lib/raster";
import type { Plan, Project } from "@/lib/types";
import { LogoMark, Lockup } from "./Brand";

type Row = Project & { pisos: number; variantes: number; thumb?: string };

/** «hoje», «ontem», «há 3 dias», «há 2 semanas», ou a data. */
function quando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) return `há ${dias} dias`;
  if (dias < 30) return `há ${Math.floor(dias / 7)} ${dias < 14 ? "semana" : "semanas"}`;
  return d.toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });
}

const FEATURES: { t: string; s: string; d: ReactNode }[] = [
  { t: "Importar", s: "Imagem ou PDF", d: <path d="M12 4v11M7 10l5 5 5-5M5 19h14" /> },
  { t: "Redesenhar", s: "Paredes e móveis", d: <path d="M4 20V4h16v16zM4 12h7M15 12h5M11 12a4 4 0 0 1 4-4" /> },
  { t: "Obra", s: "Áreas e orçamento", d: <path d="M5 20h14M7 20V9l5-4 5 4v11M10 14h4" /> },
  { t: "3D", s: "Entrar nas divisões", d: <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /> },
];

export function ProjectsList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const sb = supabase();
        const { data: projects, error } = await sb.from("projects").select("*").order("updated_at", { ascending: false });
        if (error) throw error;
        const ids = (projects ?? []).map((p) => p.id);
        let plans: Pick<Plan, "id" | "project_id" | "image_path" | "position">[] = [];
        let vars: { plan_id: string }[] = [];
        if (ids.length) {
          const r = await sb.from("plans").select("id,project_id,image_path,position").in("project_id", ids).order("position");
          if (r.error) throw r.error;
          plans = r.data ?? [];
          if (plans.length) {
            const v = await sb.from("variants").select("plan_id").in("plan_id", plans.map((p) => p.id));
            if (!v.error) vars = v.data ?? [];
          }
        }
        const projectOf: Record<string, string> = {};
        const firstImage: Record<string, string> = {};
        const count: Record<string, number> = {};
        const nVar: Record<string, number> = {};
        for (const pl of plans) {
          projectOf[pl.id] = pl.project_id;
          count[pl.project_id] = (count[pl.project_id] ?? 0) + 1;
          if (pl.image_path && !firstImage[pl.project_id]) firstImage[pl.project_id] = thumbPathFor(pl.image_path);
        }
        for (const v of vars) {
          const p = projectOf[v.plan_id];
          if (p) nVar[p] = (nVar[p] ?? 0) + 1;
        }
        const urls = await signedUrls(Object.values(firstImage)).catch(() => ({}) as Record<string, string>);
        setRows(
          (projects ?? []).map((p) => ({
            ...(p as Project),
            pisos: count[p.id] ?? 0,
            variantes: nVar[p.id] ?? 0,
            thumb: firstImage[p.id] ? urls[firstImage[p.id]] : undefined,
          })),
        );
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      }
    })();
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 pb-10 pt-5 sm:px-6 sm:pt-8">
      {/* Cabeçalho: marca à esquerda, o que a app faz e o botão principal à direita */}
      <section className="glass relative overflow-hidden rounded-[28px] p-6 sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(rgba(29,95,214,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(29,95,214,.07) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            maskImage: "linear-gradient(90deg, transparent 0%, #000 55%, #000 100%)",
            WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 55%, #000 100%)",
          }}
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <Lockup />
          <div className="flex max-w-md flex-col gap-4 lg:items-end lg:text-right">
            <p className="text-[16px] leading-snug text-ink/80">
              Importa a planta, calibra a escala e testa remodelações com as áreas e o orçamento em tempo real.
            </p>
            <Link href="/projetos/novo" className="btn btn-pri self-start px-6 text-[17px] lg:self-end" style={{ minHeight: 52, borderRadius: 16 }}>
              <span className="text-[22px] leading-none">+</span> Novo projeto
            </Link>
          </div>
        </div>

        <ul className="relative mt-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.t} className="flex items-center gap-3 rounded-[18px] border border-white/70 bg-white/60 p-3 shadow-[0_1px_2px_rgba(15,23,42,.05)]">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[12px] bg-[#E3ECFB] text-[#1D5FD6]">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {f.d}
                </svg>
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block font-semibold">{f.t}</span>
                <span className="block truncate text-[13px] text-mut">{f.s}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Projetos */}
      <section className="flex flex-col gap-4">
        <div className="flex items-baseline gap-3 px-1">
          <h1 className="text-[24px] font-bold tracking-tight">Os teus imóveis</h1>
          {rows && rows.length > 0 && (
            <span className="text-[14px] text-mut">
              {rows.length} {rows.length === 1 ? "projeto" : "projetos"} · {rows.reduce((a, r) => a + r.variantes, 0)} versões
            </span>
          )}
        </div>

        {erro && <p className="rounded-xl bg-yel px-4 py-3">Erro ao carregar: {erro}. Se persistir, a base de dados pode estar em pausa.</p>}
        {!rows && !erro && (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1].map((i) => (
              <li key={i} className="h-[300px] animate-pulse rounded-[24px] bg-white/50" />
            ))}
          </ul>
        )}

        {rows && (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((p, i) => (
              <li key={p.id} className={i === 0 ? "sm:col-span-2" : ""}>
                <Link
                  href={`/projetos/${p.id}`}
                  className={`group flex h-full overflow-hidden ${i === 0 ? "flex-col md:flex-row" : "flex-col"} rounded-[24px] border border-white/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,.06),0_18px_40px_-20px_rgba(15,23,42,.3)] transition hover:-translate-y-0.5 hover:shadow-[0_1px_2px_rgba(15,23,42,.06),0_24px_48px_-20px_rgba(15,23,42,.38)] active:scale-[.99]`}
                >
                  <div className={`relative flex aspect-[4/3] items-center justify-center bg-[#F7F8FA] p-4 ${i === 0 ? "md:w-[62%] md:flex-none" : ""}`}>
                    {p.thumb ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.thumb} alt={`Planta de ${p.name}`} className="h-full w-full rounded-[10px] object-contain mix-blend-multiply" />
                    ) : (
                      <span className="flex flex-col items-center gap-2 text-[13px] text-mut">
                        <LogoMark size={44} />
                        Sem planta
                      </span>
                    )}
                    {p.price_eur != null && (
                      <span className="glass absolute right-3 top-3 rounded-full px-3 py-1 text-[13px] font-semibold">{fmtEur(Number(p.price_eur))}</span>
                    )}
                  </div>
                  <div className={`flex flex-1 flex-col gap-2 p-4 ${i === 0 ? "md:justify-between md:p-5" : ""}`}>
                    <div>
                      {i === 0 && <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1D5FD6]">Último aberto</p>}
                      <p className={`font-bold tracking-tight ${i === 0 ? "text-[20px] leading-tight md:line-clamp-2" : "truncate text-[17px]"}`}>{p.name}</p>
                      {p.address && <p className={`text-[13px] text-mut ${i === 0 ? "mt-1 md:line-clamp-2" : "truncate"}`}>{p.address}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
                      <span className="rounded-full bg-[#E3ECFB] px-2.5 py-1 font-semibold text-[#1D5FD6]">
                        {p.pisos} {p.pisos === 1 ? "piso" : "pisos"}
                      </span>
                      <span className="rounded-full bg-[#EEF0F3] px-2.5 py-1 font-semibold text-ink/70">
                        {p.variantes} {p.variantes === 1 ? "versão" : "versões"}
                      </span>
                      {quando(p.updated_at) && <span className="ml-auto text-mut">Alterado {quando(p.updated_at)}</span>}
                    </div>
                    {i === 0 && (
                      <span className="btn btn-pri mt-2 hidden w-full md:inline-flex" style={{ minHeight: 46, borderRadius: 14 }}>
                        Continuar →
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/projetos/novo"
                className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-[#1D5FD6]/25 bg-white/40 p-6 text-center transition hover:border-[#1D5FD6]/50 hover:bg-white/70"
              >
                <span className="grid h-14 w-14 place-items-center rounded-full bg-[#E3ECFB] text-[30px] leading-none text-[#1D5FD6]">+</span>
                <span className="font-semibold">Novo imóvel</span>
                <span className="max-w-[220px] text-[13px] text-mut">Um projeto por imóvel. Importa a planta em imagem ou PDF.</span>
              </Link>
            </li>
          </ul>
        )}
      </section>

      {/* Assinatura, como na Home App */}
      <footer className="flex flex-col items-center gap-2 pt-8 text-center">
        <LogoMark size={48} />
        <span className="text-[22px] font-bold tracking-tight">Renovação da casa</span>
        <span className="text-[11px] font-medium uppercase tracking-[0.38em] text-mut">Proteína Lúdica</span>
      </footer>
    </main>
  );
}
