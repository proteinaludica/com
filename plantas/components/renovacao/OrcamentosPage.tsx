"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { fmtNumber, parsePtNumber } from "@/lib/raster";
import { newId, normalizeTrace, type TraceData } from "@/lib/trace";
import { DEFAULT_WORKS, withApartDefaults, type Work } from "@/lib/geometry/obra";
import {
  ALERT_LABELS,
  UNITS,
  VAT_MODES,
  chapterOf,
  compareQuotes,
  lineValue,
  parsePastedTable,
  questionsText,
  quoteAlerts,
  quoteTotals,
  unitLabel,
  type Alert,
  type Quote,
  type QuoteLine,
  type Unit,
  type VatMode,
} from "@/lib/renovacao/orcamentos";
import { measuresFrom } from "@/lib/renovacao/medicoes";
import { openQuoteStore, type QuoteStore } from "@/lib/renovacao/store";
import type { Plan, Project } from "@/lib/types";
import { TopBar } from "../TopBar";

type VariantRow = { id: string; plan_id: string; name: string; is_original: boolean; data: TraceData; created_at: string };

const eur = (v: number | null) => (v == null ? "—" : `${fmtNumber(v, 2)} €`);
const qtyTxt = (v: number | null | undefined, u?: Unit | null) => (v == null ? "—" : `${fmtNumber(v, 2)}${u ? " " + unitLabel(u) : ""}`);
const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Campo numérico em português que só grava ao sair (vírgula decimal). */
function NumInput({
  value,
  onCommit,
  label,
  placeholder,
  className = "",
}: {
  value: number | null | undefined;
  onCommit: (v: number | null) => void;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const [txt, setTxt] = useState(value != null ? fmtNumber(value, 2) : "");
  return (
    <input
      aria-label={label}
      className={`field text-right ${className}`}
      inputMode="decimal"
      value={txt}
      placeholder={placeholder}
      onChange={(e) => setTxt(e.target.value)}
      onBlur={() => {
        const v = txt.trim() === "" ? null : parsePtNumber(txt.replace(/%/g, ""));
        if (txt.trim() !== "" && (v == null || v < 0)) return setTxt(value != null ? fmtNumber(value, 2) : "");
        onCommit(v);
      }}
    />
  );
}

async function copyText(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    return false;
  }
}

export function OrcamentosPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [chosen, setChosen] = useState<Record<string, string>>({}); // plan_id → variant id
  const [works, setWorks] = useState<Work[]>(DEFAULT_WORKS);
  const [store, setStore] = useState<QuoteStore | null>(null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [editing, setEditing] = useState<Quote | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const sb = supabase();
        const [p, pl] = await Promise.all([
          sb.from("projects").select("*").eq("id", id).maybeSingle(),
          sb.from("plans").select("*").eq("project_id", id).order("position"),
        ]);
        if (p.error) throw p.error;
        if (pl.error) throw pl.error;
        const proj = p.data as Project | null;
        setProject(proj);
        if (Array.isArray(proj?.prices)) setWorks(withApartDefaults(proj.prices as Work[]));
        const planList = (pl.data ?? []) as Plan[];
        setPlans(planList);
        if (planList.length) {
          const v = await sb
            .from("variants")
            .select("id,plan_id,name,data,is_original,created_at")
            .in(
              "plan_id",
              planList.map((x) => x.id),
            )
            .order("created_at");
          if (v.error) throw v.error;
          const rows: VariantRow[] = (v.data ?? []).map((r) => ({ ...r, is_original: !!r.is_original, data: normalizeTrace(r.data) }));
          setVariants(rows);
          // por omissão, a Original de cada piso (ou a mais antiga)
          const pick: Record<string, string> = {};
          for (const x of planList) {
            const mine = rows.filter((r) => r.plan_id === x.id);
            const o = mine.find((r) => r.is_original) ?? mine[0];
            if (o) pick[x.id] = o.id;
          }
          setChosen(pick);
        }
        const q = await openQuoteStore(id);
        setStore(q.store);
        setQuotes(q.quotes);
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const measures = useMemo(() => {
    const floors = plans
      .map((pl) => {
        const v = variants.find((x) => x.id === chosen[pl.id]);
        return v ? { floorH: pl.ceiling_h != null ? Number(pl.ceiling_h) : null, data: v.data } : null;
      })
      .filter(Boolean) as { floorH: number | null; data: TraceData }[];
    return measuresFrom(floors, works);
  }, [plans, variants, chosen, works]);

  const cmp = useMemo(() => compareQuotes(quotes, measures), [quotes, measures]);
  const alerts = useMemo(() => quoteAlerts(quotes, measures), [quotes, measures]);

  async function save(q: Quote) {
    if (!store) return;
    try {
      const saved = await store.save(q);
      setQuotes((list) => (list.some((x) => x.id === saved.id) ? list.map((x) => (x.id === saved.id ? saved : x)) : [...list, saved]));
      setEditing(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  async function remove(qid: string) {
    if (!store) return;
    try {
      await store.remove(qid);
      setQuotes((list) => list.filter((x) => x.id !== qid));
      setConfirmDel(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    }
  }

  if (loading) return <p className="p-6 text-mut">A carregar…</p>;
  if (!project)
    return (
      <>
        <TopBar />
        <main className="p-6">
          <p>Projeto não encontrado.</p>
          <Link className="btn mt-3" href="/">
            Voltar aos projetos
          </Link>
        </main>
      </>
    );

  const noHeight = measures.some((m) => m.missingH);

  return (
    <>
      <TopBar crumbs={[{ href: `/projetos/${project.id}`, label: project.name }, { label: "Renovação" }]} />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-5 p-4">
        <div>
          <h1 className="text-xl font-bold">Orçamentos de empreiteiros</h1>
          <p className="text-[14px] text-mut">
            Compara os orçamentos entre si e com as medições da planta. A app não diz se um preço é caro ou barato: mostra o que falta, o
            que não bate certo e o que perguntar.
          </p>
        </div>

        {erro && <p className="rounded-md bg-yel px-3 py-2">Erro: {erro}</p>}
        {store?.local && (
          <p className="rounded-md bg-yel px-3 py-2 text-[14px]">
            Os orçamentos estão a ser guardados <strong>só neste aparelho</strong>: a tabela da base de dados ainda não foi criada. Fica
            ativa depois do «merge tu».
          </p>
        )}

        {/* Medições */}
        <section className="card grid gap-3 p-4">
          <h2 className="text-lg font-semibold">Medições da planta</h2>
          {plans.length === 0 ? (
            <p className="text-[14px] text-mut">Este projeto ainda não tem plantas: os orçamentos comparam-se só entre si.</p>
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {plans.map((pl) => {
                  const mine = variants.filter((v) => v.plan_id === pl.id);
                  return (
                    <label key={pl.id} className="grid gap-1">
                      <span className="label">{pl.floor_name}: medir a versão</span>
                      <select className="field" value={chosen[pl.id] ?? ""} onChange={(e) => setChosen({ ...chosen, [pl.id]: e.target.value })}>
                        {mine.length === 0 && <option value="">Sem divisões</option>}
                        {mine.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.is_original ? `🔒 ${v.name}` : v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}
              </div>
              <table className="w-full text-[14px] tabular-nums">
                <tbody>
                  {measures.map((m) => (
                    <tr key={m.job_id} className="border-t border-rule">
                      <td className="py-1 pr-2">{m.name}</td>
                      <td className="py-1 text-right">{m.missingH ? <span className="text-mut">falta o pé direito</span> : qtyTxt(m.qty, "m2")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-[12px] text-mut">
                Trabalhos e tipos de divisão do separador «Obra» de cada piso. Liga cada linha do orçamento a um destes trabalhos para comparar
                quantidades.
                {noHeight && " Sem pé direito não há área de paredes: põe-no no separador «Obra»."}
              </p>
            </>
          )}
        </section>

        {/* Orçamentos */}
        <section className="grid gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Orçamentos</h2>
            {!editing && (
              <button
                className="btn btn-pri ml-auto"
                onClick={() => setEditing({ id: uuid(), project_id: id, contractor: "", quote_date: null, vat_mode: "nao_indicado", vat_rate: null, lines: [] })}
              >
                + Novo orçamento
              </button>
            )}
          </div>

          {editing && <QuoteEditor key={editing.id} initial={editing} works={works} onCancel={() => setEditing(null)} onSave={save} />}

          {quotes.length === 0 && !editing && (
            <div className="card p-6 text-center text-mut">Ainda não há orçamentos. Junta 2 ou 3 para os comparar.</div>
          )}

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {quotes.map((q, i) => {
              const t = quoteTotals(q);
              const n = alerts.filter((a) => a.quote_id === q.id).length;
              return (
                <li key={q.id} className="card grid gap-1 p-3">
                  <p className="font-semibold">{q.contractor || `Orçamento ${i + 1}`}</p>
                  <p className="text-[13px] text-mut">
                    {q.lines.length} linhas{q.quote_date ? ` · ${q.quote_date.split("-").reverse().join("/")}` : ""}
                  </p>
                  <p className="text-[14px] tabular-nums">
                    Sem IVA: <strong>{eur(t.base)}</strong>
                    <br />
                    Com IVA: <strong>{t.withVat == null ? "por saber" : eur(t.withVat)}</strong>
                  </p>
                  {n > 0 && <p className="w-fit rounded bg-yel px-2 text-[12px]">{n} alertas</p>}
                  {confirmDel === q.id ? (
                    <div className="mt-1 grid gap-2 rounded-md bg-yel p-2 text-[14px]">
                      <p>Apagar este orçamento?</p>
                      <div className="flex gap-2">
                        <button className="btn btn-danger" onClick={() => remove(q.id)}>
                          Sim, apagar
                        </button>
                        <button className="btn" onClick={() => setConfirmDel(null)}>
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-1 flex gap-2">
                      <button className="btn" onClick={() => setEditing(q)} disabled={!!editing}>
                        Editar
                      </button>
                      <button className="btn btn-danger" onClick={() => setConfirmDel(q.id)}>
                        Apagar
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* Quadro comparativo */}
        {quotes.some((q) => q.lines.length) && (
          <section className="card grid gap-3 p-4">
            <h2 className="text-lg font-semibold">Quadro comparativo</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-[13px] tabular-nums">
                <thead className="text-mut">
                  <tr>
                    <th className="py-1 text-left font-medium">Trabalho</th>
                    <th className="py-1 text-right font-medium">Planta</th>
                    {quotes.map((q, i) => (
                      <th key={q.id} className="py-1 pl-2 text-right font-medium">
                        {q.contractor || `Orçamento ${i + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cmp.chapters.map((ch) => (
                    <ChapterRows key={ch.chapter} ch={ch} quotes={quotes} />
                  ))}
                  <tr className="border-t-2 border-ink font-semibold">
                    <td className="py-1" colSpan={2}>
                      Total sem IVA
                    </td>
                    {cmp.totals.map((t, i) => (
                      <td key={i} className="py-1 pl-2 text-right">
                        {eur(t.base)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-1" colSpan={2}>
                      IVA
                    </td>
                    {cmp.totals.map((t, i) => (
                      <td key={i} className={`py-1 pl-2 text-right ${t.vat == null ? "bg-yel" : ""}`}>
                        {t.vat == null ? "por saber" : eur(t.vat)}
                      </td>
                    ))}
                  </tr>
                  <tr className="font-bold">
                    <td className="py-1" colSpan={2}>
                      Total com IVA
                    </td>
                    {cmp.totals.map((t, i) => (
                      <td key={i} className="py-1 pl-2 text-right">
                        {t.withVat == null ? "—" : eur(t.withVat)}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[12px] text-mut">
              A amarelo: o que falta num orçamento e existe noutro, e quantidades mais de 10 % diferentes da planta ou entre empreiteiros.
            </p>
          </section>
        )}

        {/* Alertas e perguntas */}
        {quotes.length > 0 && (
          <section className="grid gap-3">
            <h2 className="text-lg font-semibold">Alertas e perguntas para cada empreiteiro</h2>
            {quotes.map((q, i) => (
              <QuestionsCard key={q.id} quote={q} name={q.contractor || `Orçamento ${i + 1}`} alerts={alerts.filter((a) => a.quote_id === q.id)} />
            ))}
          </section>
        )}
      </main>
    </>
  );
}

function ChapterRows({ ch, quotes }: { ch: ReturnType<typeof compareQuotes>["chapters"][number]; quotes: Quote[] }) {
  return (
    <>
      <tr className="border-t border-rule bg-bg">
        <td className="py-1 font-semibold" colSpan={2 + quotes.length}>
          {ch.chapter}
        </td>
      </tr>
      {ch.rows.map((row) => {
        const qtys = row.cells.filter((c) => c && c.qty != null).map((c) => c!.qty!);
        const spread = qtys.length > 1 && Math.max(...qtys) > 0 && (Math.max(...qtys) - Math.min(...qtys)) / Math.max(...qtys) > 0.1;
        return (
          <tr key={row.key} className="border-t border-rule">
            <td className="py-1 pr-2">{row.label}</td>
            <td className="py-1 text-right text-mut">{row.measure && !row.measure.missingH ? qtyTxt(row.measure.qty, "m2") : ""}</td>
            {row.cells.map((c, i) => {
              if (!c)
                return (
                  <td key={i} className="bg-yel py-1 pl-2 text-right">
                    falta
                  </td>
                );
              const vsPlan =
                row.measure && !row.measure.missingH && c.unit === "m2" && c.qty != null && row.measure.qty > 0
                  ? Math.abs(c.qty - row.measure.qty) / Math.max(c.qty, row.measure.qty) > 0.1
                  : false;
              return (
                <td key={i} className={`py-1 pl-2 text-right ${vsPlan || spread ? "bg-yel" : ""}`}>
                  {eur(c.value)}
                  {c.qty != null && <span className="block text-[11px] text-mut">{qtyTxt(c.qty, c.unit)}</span>}
                </td>
              );
            })}
          </tr>
        );
      })}
      <tr className="text-mut">
        <td className="py-1 text-right" colSpan={2}>
          Subtotal
        </td>
        {ch.subtotals.map((s, i) => (
          <td key={i} className="py-1 pl-2 text-right">
            {eur(s)}
          </td>
        ))}
      </tr>
    </>
  );
}

function QuestionsCard({ quote, name, alerts }: { quote: Quote; name: string; alerts: Alert[] }) {
  const [copied, setCopied] = useState<"ok" | "erro" | null>(null);
  const text = questionsText(quote, alerts);
  return (
    <div className="card grid gap-2 p-4">
      <div className="flex items-center gap-2">
        <h3 className="font-semibold">{name}</h3>
        <span className="text-[13px] text-mut">{alerts.length ? `${alerts.length} alertas` : "sem alertas"}</span>
      </div>
      {alerts.length > 0 && (
        <ul className="grid gap-1 text-[14px]">
          {alerts.map((a, i) => (
            <li key={i} className="rounded-md bg-yel px-2 py-1">
              <strong>{ALERT_LABELS[a.kind]}:</strong> {a.text}
            </li>
          ))}
        </ul>
      )}
      <label className="label" htmlFor={`perg-${quote.id}`}>
        Mensagem para o empreiteiro
      </label>
      <textarea id={`perg-${quote.id}`} className="field min-h-[140px] text-[14px]" readOnly value={text} onFocus={(e) => e.target.select()} />
      <div className="flex items-center gap-2">
        <button
          className="btn btn-pri"
          onClick={async () => {
            setCopied((await copyText(text)) ? "ok" : "erro");
            setTimeout(() => setCopied(null), 2500);
          }}
        >
          Copiar
        </button>
        {copied === "ok" && <span className="text-[13px] text-mut">Copiado.</span>}
        {copied === "erro" && <span className="text-[13px] text-mut">Não deu para copiar: seleciona o texto e copia.</span>}
      </div>
    </div>
  );
}

function QuoteEditor({
  initial,
  works,
  onCancel,
  onSave,
}: {
  initial: Quote;
  works: Work[];
  onCancel: () => void;
  onSave: (q: Quote) => Promise<void>;
}) {
  const [q, setQ] = useState<Quote>(initial);
  const [paste, setPaste] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof parsePastedTable> | null>(null);
  const [busy, setBusy] = useState(false);
  const setLine = (lid: string, patch: Partial<QuoteLine>) => setQ({ ...q, lines: q.lines.map((l) => (l.id === lid ? { ...l, ...patch } : l)) });
  const t = quoteTotals(q);
  const chapters = Array.from(new Set(q.lines.map(chapterOf)));

  return (
    <div className="card grid gap-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">
          <span className="label">Empreiteiro</span>
          <input className="field" value={q.contractor} onChange={(e) => setQ({ ...q, contractor: e.target.value })} placeholder="ex.: Construções Silva" />
        </label>
        <label className="grid gap-1">
          <span className="label">Data do orçamento</span>
          <input className="field" type="date" value={q.quote_date ?? ""} onChange={(e) => setQ({ ...q, quote_date: e.target.value || null })} />
        </label>
        <label className="grid gap-1">
          <span className="label">IVA</span>
          <select className="field" value={q.vat_mode} onChange={(e) => setQ({ ...q, vat_mode: e.target.value as VatMode })}>
            {VAT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="label">Taxa de IVA (%)</span>
          <NumInput label="Taxa de IVA" value={q.vat_rate} placeholder="a confirmar" onCommit={(v) => setQ({ ...q, vat_rate: v })} />
        </label>
      </div>

      {/* Colar tabela */}
      <div className="grid gap-2 rounded-lg border border-rule p-3">
        <p className="label">Colar tabela (do Excel, Numbers ou PDF)</p>
        <textarea
          className="field min-h-[100px] text-[14px]"
          value={paste}
          placeholder={"Capítulo · Descrição · Qtd · Unidade · Preço unitário · Total\n(colunas separadas por tabulação ou «;»)"}
          onChange={(e) => {
            setPaste(e.target.value);
            setPreview(null);
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={!paste.trim()} onClick={() => setPreview(parsePastedTable(paste, () => newId("l")))}>
            Ler tabela
          </button>
          {preview && preview.lines.length > 0 && (
            <button
              className="btn btn-pri"
              onClick={() => {
                setQ({ ...q, lines: [...q.lines, ...preview.lines] });
                setPaste("");
                setPreview(null);
              }}
            >
              Juntar {preview.lines.length} linhas
            </button>
          )}
        </div>
        {preview && (
          <div className="grid gap-1 text-[13px]">
            <p className="text-mut">
              {preview.lines.length} linhas lidas{preview.header ? " (com cabeçalho)" : " (colunas pela posição)"}
              {preview.ignored ? ` · ${preview.ignored} ignoradas (totais ou incompletas)` : ""}.
            </p>
            <div className="max-h-[220px] overflow-auto">
              <table className="w-full tabular-nums">
                <tbody>
                  {preview.lines.map((l) => (
                    <tr key={l.id} className="border-t border-rule">
                      <td className="py-1 pr-2 text-mut">{l.chapter}</td>
                      <td className="py-1 pr-2">{l.description}</td>
                      <td className="py-1 pr-2 text-right">{qtyTxt(l.qty, l.unit)}</td>
                      <td className="py-1 text-right">{eur(lineValue(l))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Linhas */}
      <div className="grid gap-2">
        <p className="label">Linhas do orçamento</p>
        <datalist id="capitulos">
          {chapters.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {q.lines.length === 0 && <p className="text-[14px] text-mut">Sem linhas. Cola uma tabela ou acrescenta à mão.</p>}
        {q.lines.map((l) => {
          const calc = l.qty != null && l.unit_price != null ? l.qty * l.unit_price : null;
          const bad = calc != null && l.total != null && Math.abs(calc - l.total) > 1;
          return (
            <div key={l.id} className="grid gap-2 rounded-lg border border-rule p-2">
              <div className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]">
                <input
                  aria-label="Capítulo"
                  list="capitulos"
                  className="field"
                  placeholder="Capítulo"
                  value={l.chapter}
                  onChange={(e) => setLine(l.id, { chapter: e.target.value })}
                />
                <input
                  aria-label="Descrição"
                  className="field"
                  placeholder="Descrição"
                  value={l.description}
                  onChange={(e) => setLine(l.id, { description: e.target.value })}
                />
                <button className="btn" aria-label="Apagar linha" onClick={() => setQ({ ...q, lines: q.lines.filter((x) => x.id !== l.id) })}>
                  ✕
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
                <select
                  aria-label="Trabalho da Obra"
                  className="field col-span-2 sm:col-span-1"
                  value={l.job_id ?? ""}
                  onChange={(e) => setLine(l.id, { job_id: e.target.value || null, unit: e.target.value && !l.unit ? "m2" : l.unit })}
                >
                  <option value="">Sem ligação à planta</option>
                  {works.map((w) => (
                    <option key={w.id} value={w.id}>
                      ↔ {w.name}
                    </option>
                  ))}
                </select>
                <NumInput key={`q${l.id}${l.qty}`} label="Quantidade" placeholder="Qtd" value={l.qty} onCommit={(v) => setLine(l.id, { qty: v })} />
                <select
                  aria-label="Unidade"
                  className="field"
                  value={l.unit ?? ""}
                  onChange={(e) => setLine(l.id, { unit: (e.target.value || null) as Unit | null })}
                >
                  <option value="">Unid.</option>
                  {UNITS.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <NumInput
                  key={`p${l.id}${l.unit_price}`}
                  label="Preço unitário"
                  placeholder="€/un"
                  value={l.unit_price}
                  onCommit={(v) => setLine(l.id, { unit_price: v })}
                />
                <NumInput
                  key={`t${l.id}${l.total}`}
                  label="Total"
                  placeholder={calc != null ? fmtNumber(calc, 2) : "Total €"}
                  value={l.total}
                  className={bad ? "bg-yel" : ""}
                  onCommit={(v) => setLine(l.id, { total: v })}
                />
              </div>
            </div>
          );
        })}
        <button
          className="btn"
          onClick={() =>
            setQ({ ...q, lines: [...q.lines, { id: newId("l"), chapter: q.lines.at(-1)?.chapter ?? "", description: "", qty: null, unit: null, unit_price: null, total: null, job_id: null }] })
          }
        >
          + Acrescentar linha
        </button>
      </div>

      <p className="flex flex-wrap justify-between gap-2 border-t border-rule pt-2 text-[15px] tabular-nums">
        <span>
          Sem IVA: <strong>{eur(t.base)}</strong>
        </span>
        <span>
          Com IVA: <strong>{t.withVat == null ? "por saber" : eur(t.withVat)}</strong>
        </span>
      </p>

      <div className="flex gap-2">
        <button
          className="btn btn-pri"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onSave({ ...q, contractor: q.contractor.trim() });
            setBusy(false);
          }}
        >
          {busy ? "A guardar…" : "Guardar orçamento"}
        </button>
        <button className="btn" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
