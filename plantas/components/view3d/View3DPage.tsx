"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BrandLink } from "@/components/Brand";
import { useParams, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase/client";
import { normalizeTrace, type TraceData } from "@/lib/trace";
import { roomAt } from "@/lib/geometry/walls3d";
import { Icon } from "@/components/editor/icons";
import type { Walk } from "./Scene";

// three.js só é carregado nesta página
const Scene = dynamic(() => import("./Scene").then((m) => m.Scene), {
  ssr: false,
  loading: () => <p className="absolute inset-0 grid place-items-center text-mut">A preparar o 3D…</p>,
});

type Row = { id: string; name: string; is_original: boolean; locked: boolean; data: TraceData };

export function View3DPage() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const search = useSearchParams();
  const [project, setProject] = useState<string>("…");
  const [floor, setFloor] = useState<string>("…");
  const [height, setHeight] = useState(2.6);
  const [rows, setRows] = useState<Row[]>([]);
  const [vid, setVid] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [view, setView] = useState<"geral" | "cima">("geral");
  const [low, setLow] = useState(false);
  const [textures, setTextures] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const sb = supabase();
        const [p, pl, v] = await Promise.all([
          sb.from("projects").select("id,name").eq("id", id).maybeSingle(),
          sb.from("plans").select("*").eq("id", planId).maybeSingle(),
          sb.from("variants").select("id,name,data,locked,is_original,created_at").eq("plan_id", planId).order("created_at"),
        ]);
        if (p.error) throw p.error;
        if (pl.error) throw pl.error;
        if (v.error) throw v.error;
        setProject(p.data?.name ?? "Projeto");
        setFloor(pl.data?.floor_name ?? "Piso");
        if (pl.data?.ceiling_h != null && Number(pl.data.ceiling_h) > 1) setHeight(Number(pl.data.ceiling_h));
        const rs: Row[] = (v.data ?? []).map((r) => ({
          id: r.id,
          name: r.name,
          is_original: !!r.is_original,
          locked: !!r.locked,
          data: normalizeTrace(r.data),
        }));
        const oi = Math.max(0, rs.findIndex((r) => r.is_original));
        if (rs.length) rs[oi] = { ...rs[oi], is_original: true };
        setRows(rs);
        // ?dentro=x,y,ângulo abre já dentro do imóvel nesse ponto (útil para partilhar uma vista)
        const d = search.get("dentro")?.split(",").map(Number);
        if (d && d.length >= 2 && d.every(Number.isFinite)) setWalk({ x: d[0], y: d[1], yaw: d[2] ?? 0, pitch: -0.05 });
        const want = search.get("v");
        setVid(rs.find((r) => r.id === want)?.id ?? rs[oi]?.id ?? null);
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [id, planId, search]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const cur = rows.find((r) => r.id === vid) ?? null;
  const here = walk && cur ? roomAt([walk.x, walk.y], cur.data.rooms) : null;

  // «Dentro»: arrastar olha à volta (360° para os lados, ±60° para cima e para baixo)
  function onDown(e: React.PointerEvent) {
    if (walk) drag.current = { x: e.clientX, y: e.clientY };
  }
  function onMove(e: React.PointerEvent) {
    if (!walk || !drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = { x: e.clientX, y: e.clientY };
    setWalk((w) => (w ? { ...w, yaw: w.yaw + dx * 0.005, pitch: Math.max(-1.05, Math.min(1.05, w.pitch + dy * 0.004)) } : w));
  }
  function onUp() {
    drag.current = null;
  }

  function saveImage() {
    const c = canvas.current;
    if (!c) return;
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${project} — ${cur?.name ?? "3D"}.png`;
    a.click();
  }

  return (
    <div className="flex h-dvh flex-col gap-3 p-3">
      <header className="glass flex min-h-[60px] flex-none items-center gap-3 rounded-[20px] py-2 pl-2.5 pr-3">
        <BrandLink />
        <div className="flex min-w-0 flex-1 flex-col leading-tight">
          <Link href={`/projetos/${id}`} className="truncate text-[15px] font-bold tracking-tight">
            {project}
          </Link>
          <span className="truncate text-[12px] text-mut">
            {floor} · vista 3D · pé direito {String(height.toFixed(2)).replace(".", ",")} m
          </span>
        </div>
        <div className="flex flex-none items-center gap-0.5 overflow-x-auto rounded-xl bg-[rgba(15,23,42,.06)] p-[3px]" role="tablist" aria-label="Versões">
          {rows.map((r) => (
            <button
              key={r.id}
              role="tab"
              aria-selected={r.id === vid}
              onClick={() => setVid(r.id)}
              className={`flex h-[34px] items-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[13px] font-semibold ${
                r.id === vid ? "bg-paper text-ink shadow-[0_1px_3px_rgba(15,23,42,.18)]" : "text-[#334155] dark:text-mut"
              }`}
            >
              {r.is_original && r.locked && <Icon name="lock" size={12} />}
              {r.is_original ? "Original" : r.name}
            </button>
          ))}
        </div>
        <div className="flex flex-none rounded-xl bg-[rgba(15,23,42,.06)] p-[3px]">
          <Link
            href={`/projetos/${id}/pisos/${planId}`}
            className="grid h-[34px] w-12 place-items-center rounded-[9px] text-[13px] font-bold text-[#334155] dark:text-mut"
          >
            2D
          </Link>
          <span className="grid h-[34px] w-12 place-items-center rounded-[9px] bg-ink text-[13px] font-bold text-paper">3D</span>
        </div>
      </header>

      <div
        className="canvas-card relative min-h-0 flex-1 overflow-hidden"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {erro && <p className="absolute inset-0 grid place-items-center text-neg">Erro: {erro}</p>}
        {cur && (
          <div className="absolute inset-0">
          <Scene
            data={cur.data}
            height={height}
            textures={textures}
            low={low}
            walk={walk}
            view={view}
            onWalk={setWalk}
            onBlocked={() => setToast(walk ? "Há uma parede no caminho: passa por uma porta." : "Toca no chão de uma divisão para entrar.")}
            onCanvas={(c) => (canvas.current = c)}
          />
          </div>
        )}

        {walk && (
          <div className="glass pointer-events-none absolute left-3 top-3 rounded-[20px] px-5 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-mut">Estás em</p>
            <p className="text-[24px] font-extrabold tracking-tight">{here?.name ?? "—"}</p>
          </div>
        )}
        {toast && (
          <p className="glass pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full px-4 py-2 text-[14px] font-semibold">{toast}</p>
        )}

        <p className="glass pointer-events-none absolute bottom-[76px] left-1/2 hidden max-w-[80%] -translate-x-1/2 rounded-full px-3 py-1 text-center text-[12px] md:block">
          {walk
            ? "Arrasta para olhar à volta · toca no chão para andar até lá"
            : "Arrasta para rodar · dois dedos para aproximar ou deslocar · toca no chão de uma divisão para entrar"}
        </p>

        <div className="glass absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-[18px] px-1.5 py-1.5">
          <button
            className={`btn btn-sm ${!walk && view === "geral" ? "btn-pri" : ""}`}
            onClick={() => {
              setWalk(null);
              setView("geral");
            }}
          >
            Vista geral
          </button>
          <button
            className={`btn btn-sm ${!walk && view === "cima" ? "btn-pri" : ""}`}
            onClick={() => {
              setWalk(null);
              setView("cima");
            }}
          >
            De cima
          </button>
          <span className="mx-1 h-6 w-px bg-[rgba(15,23,42,.12)]" />
          <button className={`btn btn-sm ${low ? "btn-pri" : ""}`} aria-pressed={low} onClick={() => setLow((l) => !l)} disabled={!!walk}>
            Paredes baixas
          </button>
          <button className={`btn btn-sm ${textures ? "btn-pri" : ""}`} aria-pressed={textures} onClick={() => setTextures((t) => !t)}>
            Materiais
          </button>
          <span className="mx-1 h-6 w-px bg-[rgba(15,23,42,.12)]" />
          <button className="btn btn-sm" onClick={saveImage}>
            Guardar imagem
          </button>
        </div>
      </div>
    </div>
  );
}
