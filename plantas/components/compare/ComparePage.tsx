"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/client";
import { compareRooms, polygonArea } from "@/lib/geometry";
import { bestScale, scaleOptions } from "@/lib/geometry/paper";
import { planBounds, planSvg } from "@/lib/planSvg";
import { fmtNumber } from "@/lib/raster";
import { normalizeTrace, roomFill, type TraceData } from "@/lib/trace";
import { buildPdf, downloadBlob, pdfFileName, svgToPng } from "@/lib/exportPdf";

type Row = { id: string; name: string; is_original: boolean; data: TraceData };

const label = (v: Row) => (v.is_original ? "Original" : v.name);
const util = (d: TraceData) => d.rooms.filter((r) => r.type !== "ext").reduce((s, r) => s + polygonArea(r.pts), 0);
const signed = (v: number) => (Math.abs(v) < 0.005 ? "0" : `${v > 0 ? "+" : "−"}${fmtNumber(Math.abs(v), 2)}`);
const signCls = (v: number) => (Math.abs(v) < 0.005 ? "" : v > 0 ? "font-semibold text-pos" : "font-semibold text-neg");

export function ComparePage() {
  const { id, planId } = useParams<{ id: string; planId: string }>();
  const [project, setProject] = useState<string>("…");
  const [floor, setFloor] = useState<string>("…");
  const [rows, setRows] = useState<Row[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [left, setLeft] = useState<string>("");
  const [right, setRight] = useState<string>("");
  const [furniture, setFurniture] = useState(true);
  const [pick, setPick] = useState<string[]>([]);
  const [scale, setScale] = useState<number | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const sb = supabase();
        const [p, pl, v] = await Promise.all([
          sb.from("projects").select("name").eq("id", id).maybeSingle(),
          sb.from("plans").select("floor_name").eq("id", planId).maybeSingle(),
          sb.from("variants").select("id,name,is_original,data,created_at").eq("plan_id", planId).order("created_at"),
        ]);
        if (p.error) throw p.error;
        if (pl.error) throw pl.error;
        if (v.error) throw v.error;
        setProject(p.data?.name ?? "Projeto");
        setFloor(pl.data?.floor_name ?? "Piso");
        const list: Row[] = (v.data ?? []).map((r) => ({ id: r.id, name: r.name, is_original: !!r.is_original, data: normalizeTrace(r.data) }));
        const oi = Math.max(0, list.findIndex((r) => r.is_original));
        if (list.length) list[oi] = { ...list[oi], is_original: true };
        setRows(list);
        const l = list[oi]?.id ?? "";
        const r = list.filter((q) => q.id !== l).at(-1)?.id ?? l;
        setLeft(l);
        setRight(r);
        setPick(Array.from(new Set([l, r].filter(Boolean))));
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [id, planId]);

  const L = rows.find((r) => r.id === left);
  const R = rows.find((r) => r.id === right);
  const orig = rows.find((r) => r.is_original) ?? null;

  const changes = useMemo(() => (L && R ? compareRooms(L.data.rooms, R.data.rooms) : []), [L, R]);
  const changed = useMemo(() => new Set(changes.filter((c) => c.changed).map((c) => c.id)), [changes]);
  const svgL = useMemo(() => (L ? planSvg(L.data, { k: 10, furniture }) : null), [L, furniture]);
  const svgR = useMemo(() => (R ? planSvg(R.data, { k: 10, furniture, highlight: L && L.id !== R.id ? changed : undefined }) : null), [R, L, furniture, changed]);

  // Escalas possíveis para as variantes escolhidas (pela maior)
  const picked = rows.filter((r) => pick.includes(r.id));
  const dims = picked.reduce(
    (m, r) => {
      const b = planBounds(r.data);
      return { w: Math.max(m.w, b.w), h: Math.max(m.h, b.h) };
    },
    { w: 0, h: 0 },
  );
  const options = picked.length ? scaleOptions(dims.w, dims.h) : [];
  const chosen = scale && options.some((o) => o.scale === scale && o.fits) ? scale : picked.length ? bestScale(dims.w, dims.h) : 100;

  async function exportPdf() {
    setBusy("A preparar o PDF…");
    setErro(null);
    try {
      const ordered = rows.filter((r) => pick.includes(r.id));
      const blob = await buildPdf({
        project,
        floor,
        scale: chosen,
        furniture,
        original: orig?.data ?? null,
        variants: ordered.map((r) => ({ name: r.name, data: r.data, isOriginal: r.is_original })),
      });
      downloadBlob(blob, pdfFileName({ project, floor, scale: chosen }));
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function exportPng(r: Row, s: { svg: string; w: number; h: number }) {
    setBusy("A preparar a imagem…");
    try {
      const blob = await svgToPng(s.svg, s.w, s.h, 8);
      downloadBlob(blob, `${project} - ${floor} - ${label(r)}.png`.replace(/[\\/:*?"<>|]+/g, " "));
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const panel = (r: Row | undefined, s: ReturnType<typeof planSvg> | null, side: "left" | "right") => (
    <section className="flex min-w-0 flex-col rounded-xl border border-rule bg-paper p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <select
          className="field h-11 w-auto min-w-[160px] font-semibold"
          value={side === "left" ? left : right}
          onChange={(e) => (side === "left" ? setLeft(e.target.value) : setRight(e.target.value))}
          aria-label={side === "left" ? "Versão à esquerda" : "Versão à direita"}
        >
          {rows.map((q) => (
            <option key={q.id} value={q.id}>
              {label(q)}
            </option>
          ))}
        </select>
        {r && (
          <span className="text-[15px] tabular-nums">
            <b>{fmtNumber(util(r.data), 2)} m²</b> <span className="text-mut">úteis</span>
          </span>
        )}
        {r && s && (
          <button className="btn ml-auto" onClick={() => exportPng(r, s)} disabled={!!busy}>
            PNG
          </button>
        )}
      </div>
      {s ? (
        <div className="overflow-auto rounded-lg bg-white [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: s.svg }} />
      ) : (
        <p className="text-mut">Sem desenho.</p>
      )}
    </section>
  );

  return (
    <div className="min-h-dvh">
      <TopBar
        crumbs={[
          { href: `/projetos/${id}`, label: project },
          { href: `/projetos/${id}/pisos/${planId}`, label: floor },
          { label: "Comparar e exportar" },
        ]}
      />
      <main className="mx-auto grid max-w-[1400px] gap-5 px-4 py-4">
        {erro && <p className="rounded-lg bg-yel px-4 py-2">Erro: {erro}</p>}
        {rows.length === 0 && !erro && <p className="text-mut">A carregar…</p>}

        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[22px] font-bold">Comparar</h1>
              <label className="flex min-h-[40px] items-center gap-2 text-[15px]">
                <input type="checkbox" className="h-5 w-5" checked={furniture} onChange={(e) => setFurniture(e.target.checked)} />
                Mostrar móveis
              </label>
              <Link className="btn ml-auto" href={`/projetos/${id}/pisos/${planId}`}>
                ← Voltar ao editor
              </Link>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {panel(L, svgL, "left")}
              {panel(R, svgR, "right")}
            </div>

            {L && R && L.id !== R.id && (
              <section className="rounded-xl border border-rule bg-paper p-4">
                <p className="label">
                  Diferenças: {label(L)} → {label(R)} (m²). A amarelo o que mudou.
                </p>
                <table className="w-full max-w-[640px] border-collapse text-[15px] tabular-nums">
                  <thead>
                    <tr className="text-left text-[12px] text-mut">
                      <th className="py-1">Divisão</th>
                      <th className="py-1 text-right">{label(L)}</th>
                      <th className="py-1 text-right">{label(R)}</th>
                      <th className="py-1 text-right">Dif.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => {
                      const room = R.data.rooms.find((q) => q.id === c.id) ?? L.data.rooms.find((q) => q.id === c.id);
                      return (
                        <tr key={c.id} className={`border-t border-rule ${c.changed ? "bg-yel" : ""}`}>
                          <td className="py-1.5">
                            {room && <span className="mr-2 inline-block h-3 w-3 rounded-sm align-[-1px]" style={{ background: roomFill(room.type) }} />}
                            {c.now == null ? <s>{c.name}</s> : c.name}
                          </td>
                          <td className="py-1.5 text-right">{c.before == null ? "—" : fmtNumber(c.before, 2)}</td>
                          <td className="py-1.5 text-right">{c.now == null ? "—" : fmtNumber(c.now, 2)}</td>
                          <td
                            className={`py-1.5 text-right ${c.before == null ? "font-semibold text-pos" : c.now == null ? "font-semibold text-neg" : signCls(c.now - c.before)}`}
                          >
                            {c.before == null ? "nova" : c.now == null ? "removida" : signed(c.now - c.before)}
                          </td>
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-ink font-bold">
                      <td className="py-1.5">Total útil</td>
                      <td className="py-1.5 text-right">{fmtNumber(util(L.data), 2)}</td>
                      <td className="py-1.5 text-right">{fmtNumber(util(R.data), 2)}</td>
                      <td className={`py-1.5 text-right ${signCls(util(R.data) - util(L.data))}`}>{signed(util(R.data) - util(L.data))}</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            )}

            <section className="grid gap-4 rounded-xl border border-rule bg-paper p-4">
              <h2 className="text-[20px] font-bold">Exportar PDF</h2>
              <div>
                <p className="label">Versões a incluir (uma folha cada)</p>
                <div className="flex flex-wrap gap-3">
                  {rows.map((r) => (
                    <label key={r.id} className="flex min-h-[40px] items-center gap-2 rounded-lg border border-rule px-3 text-[15px]">
                      <input
                        type="checkbox"
                        className="h-5 w-5"
                        checked={pick.includes(r.id)}
                        onChange={(e) => setPick((p) => (e.target.checked ? [...p, r.id] : p.filter((q) => q !== r.id)))}
                      />
                      {label(r)}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="label">Escala (folha A4)</p>
                <div className="flex flex-wrap gap-3">
                  {options.map((o) => (
                    <label
                      key={o.scale}
                      className={`flex min-h-[40px] items-center gap-2 rounded-lg border px-3 text-[15px] ${
                        o.fits ? "border-rule" : "border-rule opacity-50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="escala"
                        className="h-5 w-5"
                        disabled={!o.fits}
                        checked={chosen === o.scale}
                        onChange={() => setScale(o.scale)}
                      />
                      1:{o.scale}
                      {o.fits ? ` · ${o.orientation === "l" ? "horizontal" : "vertical"}` : " · não cabe em A4"}
                    </label>
                  ))}
                </div>
                {options.length > 0 && !options[0].fits && (
                  <p className="mt-2 text-[14px] text-mut">
                    A planta ({fmtNumber(dims.w, 2)} × {fmtNumber(dims.h, 2)} m) não cabe numa A4 a 1:50. Fica a 1:100.
                  </p>
                )}
                {options.some((o) => o.scale === 200) && (
                  <p className="mt-2 rounded-lg bg-yel px-3 py-2 text-[14px]">Atenção: nem a 1:100 cabe numa A4. Só é possível a 1:200.</p>
                )}
              </div>
              <label className="flex min-h-[40px] items-center gap-2 text-[15px]">
                <input type="checkbox" className="h-5 w-5" checked={furniture} onChange={(e) => setFurniture(e.target.checked)} />
                Incluir móveis
              </label>
              <p className="text-[14px] text-mut">
                O PDF leva: uma folha por versão com título, cotas gerais e barra de escala; o quadro de áreas com as diferenças a
                amarelo; e a lista «a confirmar na visita». Para medir no papel, imprime a 100 %.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button className="btn btn-pri" disabled={!pick.length || !!busy} onClick={exportPdf}>
                  Descarregar PDF
                </button>
                {busy && <span className="text-mut">{busy}</span>}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
