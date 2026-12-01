"use client";

import { useState } from "react";
import { fmtNumber, parsePtNumber } from "@/lib/raster";
import { FURNITURE, ROOM_TYPES, newId, type Room, type TraceData } from "@/lib/trace";
import { BASE_UNIT, budget, fixturesOf, isApart, roomQty, type Work, type WorkBase } from "@/lib/geometry/obra";

const FINISH_BASES: { id: WorkBase; label: string }[] = [
  { id: "chao", label: "Chão (m²)" },
  { id: "paredes", label: "Paredes (m²)" },
  { id: "teto", label: "Teto (m²)" },
];
const APART_BASE_OPTS: { id: WorkBase; label: string }[] = [
  { id: "roupeiros", label: "Metros de roupeiro" },
  { id: "agua", label: "Pontos de água" },
  { id: "area", label: "Área útil (m²)" },
  { id: "verba", label: "Valor fixo (verba)" },
];
const TYPES = ROOM_TYPES.filter((t) => t.id !== "ext");

const eur = (v: number) => `${fmtNumber(v, 2)} €`;

/** Campo numérico em português que só grava ao sair (vírgula decimal). */
function NumField({
  value,
  onCommit,
  disabled,
  placeholder,
  className = "",
  label,
}: {
  value: number | null | undefined;
  onCommit: (v: number | null) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  label: string;
}) {
  const [txt, setTxt] = useState(value != null ? fmtNumber(value, 2) : "");
  return (
    <input
      aria-label={label}
      className={`field text-right ${className}`}
      inputMode="decimal"
      value={txt}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(e) => setTxt(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      onBlur={() => {
        const v = txt.trim() === "" ? null : parsePtNumber(txt);
        if (txt.trim() !== "" && (v == null || v < 0)) return setTxt(value != null ? fmtNumber(value, 2) : "");
        onCommit(v);
      }}
    />
  );
}

/**
 * Pé direito do piso: campo grande com − / + de 5 cm.
 * O − / + partem do que está escrito no campo (mesmo antes de sair dele), e cada toque grava logo.
 */
function FloorHeight({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [txt, setTxt] = useState(value != null ? fmtNumber(value, 2) : "");
  const [last, setLast] = useState(value);
  if (value !== last) {
    // valor mudou por fora (gravação, outra versão): mostra-o
    setLast(value);
    setTxt(value != null ? fmtNumber(value, 2) : "");
  }
  const current = () => parsePtNumber(txt) ?? value ?? 2.6;
  const step = (d: number) => {
    const v = Math.min(9.95, Math.max(1.05, Math.round((current() + d) * 100) / 100));
    setTxt(fmtNumber(v, 2));
    onChange(v);
  };
  const commit = () => {
    if (txt.trim() === "") return onChange(null);
    const v = parsePtNumber(txt);
    if (v == null || v <= 1 || v >= 10) return setTxt(value != null ? fmtNumber(value, 2) : "");
    onChange(v);
  };
  return (
    <div className="flex items-center gap-2">
      <button className="btn h-[44px] w-[44px] flex-none p-0 text-[22px]" aria-label="Baixar 5 cm" onClick={() => step(-0.05)}>
        −
      </button>
      <div className="relative min-w-0 flex-1">
        <input
          aria-label="Pé direito do piso"
          className="field min-h-[44px] pr-8 text-center text-[20px] font-extrabold"
          inputMode="decimal"
          placeholder="2,60"
          value={txt}
          onChange={(e) => setTxt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          }}
          onBlur={commit}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-mut">m</span>
      </div>
      <button className="btn h-[44px] w-[44px] flex-none p-0 text-[22px]" aria-label="Subir 5 cm" onClick={() => step(0.05)}>
        +
      </button>
    </div>
  );
}

export function ObraPanel({
  data,
  floorH,
  works,
  editable,
  onFloorH,
  onRoom,
  onWorks,
}: {
  data: TraceData;
  floorH: number | null;
  works: Work[];
  editable: boolean; // pode mudar exceções por divisão (dados da variante)
  onFloorH: (v: number | null) => void;
  onRoom: (rid: string, patch: Partial<Room>) => void;
  onWorks: (w: Work[]) => void;
}) {
  const rooms = data.rooms.filter((r) => r.type !== "ext");
  const qs = rooms.map((r) => roomQty(r, data.els, floorH));
  const fx = fixturesOf(data.els, FURNITURE);
  const b = budget(qs, works, fx);
  const totWalls = qs.reduce((t, q) => t + (q.walls ?? 0), 0);
  const totFloor = qs.reduce((t, q) => t + q.floor, 0);
  const setWork = (wid: string, patch: Partial<Work>) => onWorks(works.map((w) => (w.id === wid ? { ...w, ...patch } : w)));
  const qtyTxt = (q: number, base: WorkBase) =>
    base === "verba" ? "1 vb" : base === "agua" ? `${q} ${q === 1 ? "ponto" : "pontos"}` : `${fmtNumber(q, 2)} ${BASE_UNIT[base]}`;

  const [tab, setTab] = useState<"acab" | "parte">("acab");
  const wallsTotal = floorH == null && qs.some((q) => q.walls == null) ? null : totWalls;

  function card(w: Work) {
    const l = b.lines.find((q) => q.id === w.id)!;
    const apart = isApart(w.base);
    const opts = apart ? APART_BASE_OPTS : FINISH_BASES;
    const unit = w.base === "verba" ? "€" : w.base === "agua" ? "€/ponto" : `€/${BASE_UNIT[w.base]}`;
    return (
      <div key={w.id} className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-[rgba(15,23,42,.07)] bg-paper p-3 shadow-[0_1px_2px_rgba(15,23,42,.05),0_8px_20px_-10px_rgba(15,23,42,.2)]">
        <div className="flex items-center gap-2">
          <input
            aria-label="Nome do trabalho"
            className="min-w-0 flex-1 rounded-lg bg-transparent px-1 py-1 text-[15px] font-bold outline-none focus:bg-[rgba(15,23,42,.05)]"
            defaultValue={w.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== w.name && setWork(w.id, { name: e.target.value.trim() })}
          />
          <button
            className="grid h-8 w-8 place-items-center rounded-full text-mut hover:bg-[rgba(15,23,42,.06)] hover:text-neg"
            aria-label={`Apagar ${w.name}`}
            title="Apagar"
            onClick={() => onWorks(works.filter((q) => q.id !== w.id))}
          >
            ✕
          </button>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_112px] gap-2">
          <select aria-label="Como se mede" className="field min-h-[38px] py-1 text-[14px]" value={w.base} onChange={(e) => setWork(w.id, { base: e.target.value as WorkBase })}>
            {opts.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
          <div className="relative">
            <NumField
              key={w.id + String(w.price)}
              label={`Preço de ${w.name}`}
              value={w.price}
              className="min-h-[38px] py-1 pr-[52px] text-[14px] font-semibold"
              onCommit={(v) => setWork(w.id, { price: v ?? 0 })}
            />
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-mut">{unit}</span>
          </div>
        </div>
        {!apart && (
          <div className="flex flex-wrap gap-1.5">
            {TYPES.map((t) => {
              const on = w.types.includes(t.id);
              return (
                <button
                  key={t.id}
                  className={`flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold ${
                    on ? "bg-ink text-paper" : "bg-[rgba(15,23,42,.05)] text-mut"
                  }`}
                  aria-pressed={on}
                  onClick={() => setWork(w.id, { types: on ? w.types.filter((q) => q !== t.id) : [...w.types, t.id] })}
                >
                  <span className="h-2 w-2 rounded-full" style={{ background: t.fill }} />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-[rgba(15,23,42,.06)] pt-2 tabular-nums">
          <span className="text-[12px] text-mut">{l.missingH ? "Falta o pé direito" : `${qtyTxt(l.qty, w.base)} × ${eur(l.price)}`}</span>
          <span className="text-[16px] font-extrabold tracking-tight">{l.missingH ? "—" : eur(l.total)}</span>
        </div>
      </div>
    );
  }

  const list = works.filter((w) => (tab === "acab" ? !isApart(w.base) : isApart(w.base)));

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {/* Resumo da versão */}
      <div
        className="rounded-[20px] p-4 text-white"
        style={{
          background: "radial-gradient(120% 140% at 0% 0%, #334155 0%, #0f172a 62%)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,.12), 0 14px 30px -10px rgba(15,23,42,.55)",
        }}
      >
        <p className="text-[11px] font-bold uppercase tracking-[.08em] text-[#94a3b8]">Orçamento desta versão</p>
        <p className="mt-1 text-[32px] font-extrabold leading-none tracking-tight tabular-nums">{eur(b.total)}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-[#cbd5e1]">
          <div>
            <p>Chão</p>
            <p className="text-[15px] font-bold text-white tabular-nums">{fmtNumber(totFloor, 1)} m²</p>
          </div>
          <div>
            <p>Paredes</p>
            <p className="text-[15px] font-bold text-white tabular-nums">{wallsTotal == null ? "—" : `${fmtNumber(wallsTotal, 1)} m²`}</p>
          </div>
          <div>
            <p>À parte</p>
            <p className="text-[15px] font-bold text-white tabular-nums">{eur(b.apart)}</p>
          </div>
        </div>
      </div>

      {/* Pé direito do piso */}
      <section className="flex min-w-0 flex-col gap-2">
        <h3 className="text-[13px] font-bold text-mut">Pé direito do piso</h3>
        <FloorHeight value={floorH} onChange={onFloorH} />
        {floorH == null && <p className="text-[11px] text-mut">Ainda sem pé direito: escreve-o ou usa − / + (começa em 2,60 m).</p>}
      </section>

      {/* Divisões */}
      <section className="flex min-w-0 flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[13px] font-bold text-mut">Divisões</h3>
          <span className="text-[11px] font-semibold text-mut">só se for diferente</span>
        </div>
        <ul className="overflow-hidden rounded-2xl border border-[rgba(15,23,42,.07)] bg-paper shadow-[0_1px_2px_rgba(15,23,42,.05),0_8px_20px_-12px_rgba(15,23,42,.2)]">
          {rooms.map((r, i) => (
            <li key={r.id} className="flex items-center gap-2 border-t border-[rgba(15,23,42,.06)] px-3 py-2 first:border-t-0">
              <span className="h-2.5 w-2.5 flex-none rounded-full" style={{ background: ROOM_TYPES.find((t) => t.id === r.type)?.fill }} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold leading-tight">{r.name}</p>
                <p className="text-[11px] leading-tight text-mut tabular-nums">
                  chão {fmtNumber(qs[i].floor, 1)} · paredes {qs[i].walls == null ? "—" : fmtNumber(qs[i].walls!, 1)} m²
                </p>
              </div>
              {r.ceiling_h != null && editable && (
                <button
                  className="grid h-7 w-7 flex-none place-items-center rounded-full text-[13px] text-mut hover:bg-[rgba(15,23,42,.06)]"
                  aria-label={`Voltar ao pé direito do piso em ${r.name}`}
                  title="Voltar ao pé direito do piso"
                  onClick={() => onRoom(r.id, { ceiling_h: null })}
                >
                  ↺
                </button>
              )}
              <div className="w-[64px] flex-none">
              <NumField
                key={r.id + String(r.ceiling_h)}
                label={`Pé direito de ${r.name}`}
                value={r.ceiling_h ?? null}
                placeholder={floorH != null ? fmtNumber(floorH, 2) : "—"}
                disabled={!editable}
                className={`min-h-[34px] px-2 py-1 text-center text-[13px] font-semibold ${r.ceiling_h != null ? "text-blue" : ""}`}
                onCommit={(v) => {
                  if (v != null && (v <= 1 || v >= 10)) return;
                  onRoom(r.id, { ceiling_h: v == null || (floorH != null && Math.abs(v - floorH) < 0.005) ? null : Math.round(v * 100) / 100 });
                }}
              />
              </div>
            </li>
          ))}
        </ul>
        <p className="text-[11px] leading-snug text-mut">
          Paredes sem portas (2,10 m) nem janelas (1,20 m), pelas faces interiores; exteriores não entram.
          {!editable && " Para um pé direito diferente numa divisão, abre uma variante."}
        </p>
      </section>

      {/* Trabalhos */}
      <section className="flex min-w-0 flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-0.5 rounded-xl bg-[rgba(15,23,42,.06)] p-[3px]" role="tablist">
          {(
            [
              ["acab", "Acabamentos", b.finishes],
              ["parte", "À parte", b.apart],
            ] as const
          ).map(([k, label, v]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`flex flex-col items-center rounded-[9px] py-1.5 leading-tight ${tab === k ? "bg-paper shadow-[0_1px_3px_rgba(15,23,42,.18)]" : "text-mut"}`}
            >
              <span className="text-[13px] font-bold">{label}</span>
              <span className="text-[11px] tabular-nums text-mut">{eur(v)}</span>
            </button>
          ))}
        </div>
        {tab === "parte" && (
          <p className="text-[11px] leading-snug text-mut">
            Na planta: {fmtNumber(fx.wardrobeM, 2)} m de roupeiros · {fx.waterPoints} {fx.waterPoints === 1 ? "ponto" : "pontos"} de água.
          </p>
        )}
        {list.map(card)}
        <button
          className="btn w-full"
          onClick={() =>
            onWorks([
              ...works,
              tab === "acab"
                ? { id: newId("t"), name: "Novo acabamento", base: "chao", price: 0, types: TYPES.map((t) => t.id) }
                : { id: newId("t"), name: "Novo trabalho à parte", base: "verba", price: 0, types: [] },
            ])
          }
        >
          + {tab === "acab" ? "Acabamento" : "Trabalho à parte"}
        </button>
        <p className="text-[11px] text-mut">Preços do projeto: valem para todas as versões.</p>
      </section>
    </div>
  );
}
