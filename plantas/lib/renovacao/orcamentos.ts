/* Renovação — Orçamentos de empreiteiros: ler tabelas coladas, totais com IVA, quadro comparativo,
   alertas e perguntas para cada empreiteiro. Só regras, sem IA e sem React.
   A app nunca diz se um preço é caro ou barato: compara o que os orçamentos dizem e o que a planta mede. */
import { parsePtNumber } from "../raster";

export type Unit = "m2" | "ml" | "un" | "vb";
export type VatMode = "incluido" | "excluido" | "nao_indicado";

export type QuoteLine = {
  id: string;
  chapter: string;
  description: string;
  job_id?: string | null; // trabalho do separador «Obra» (projects.prices)
  qty?: number | null;
  unit?: Unit | null;
  unit_price?: number | null;
  total?: number | null;
};

export type Quote = {
  id: string;
  project_id: string;
  contractor: string;
  quote_date?: string | null; // AAAA-MM-DD
  vat_mode: VatMode;
  vat_rate?: number | null; // em %, ex.: 22
  notes?: string | null;
  lines: QuoteLine[];
  created_at?: string;
  updated_at?: string;
};

export const UNITS: { id: Unit; label: string }[] = [
  { id: "m2", label: "m²" },
  { id: "ml", label: "ml" },
  { id: "un", label: "un" },
  { id: "vb", label: "vb" },
];

export const VAT_MODES: { id: VatMode; label: string }[] = [
  { id: "excluido", label: "Preços sem IVA" },
  { id: "incluido", label: "Preços com IVA incluído" },
  { id: "nao_indicado", label: "IVA não indicado" },
];

/** Diferença a partir da qual uma quantidade é assinalada (10 %). */
export const QTY_TOL = 0.1;
/** Diferença mínima (€) entre o total escrito e qtd × preço unitário. */
export const TOTAL_TOL = 1;
/** Uma verba global com descrição mais curta do que isto conta como «sem descrição». */
export const VB_MIN_DESC = 15;

const r2 = (v: number) => Math.round(v * 100) / 100;

/* ---------------- Ler números e unidades ---------------- */

/** Número à portuguesa, também com «%» ou «€» (devolve null se vazio ou inválido). */
export function num(s: string | null | undefined): number | null {
  if (s == null) return null;
  return parsePtNumber(String(s).replace(/%/g, ""));
}

/** Unidade escrita de várias formas («m2», «m²», «M2», «ml», «m.l.», «un», «vg», «verba», «gl»…). */
export function parseUnit(s: string | null | undefined): Unit | null {
  if (!s) return null;
  const t = s.trim().toLowerCase().replace(/[.\s]/g, "");
  if (!t) return null;
  if (["m2", "m²", "mq", "metro2", "metros2"].includes(t)) return "m2";
  if (["ml", "m", "mlinear", "metro", "metros"].includes(t)) return "ml";
  if (["un", "u", "uni", "und", "unid", "unidade", "unidades", "pc", "pç", "cj", "conj"].includes(t)) return "un";
  if (["vb", "vg", "verba", "gl", "global", "vbglobal"].includes(t)) return "vb";
  return null;
}

export function unitLabel(u: Unit | null | undefined): string {
  return UNITS.find((x) => x.id === u)?.label ?? "";
}

/** Texto sem acentos, minúsculas e espaços simples (para juntar linhas iguais). */
export function normText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/* ---------------- Colar tabela ---------------- */

type Col = "chapter" | "description" | "qty" | "unit" | "unit_price" | "total";

const HEADER_WORDS: { col: Col; words: string[] }[] = [
  { col: "chapter", words: ["capitulo", "cap", "seccao", "grupo"] },
  { col: "description", words: ["descricao", "designacao", "trabalho", "trabalhos", "item", "descr"] },
  { col: "qty", words: ["quantidade", "qtd", "qt", "quant", "qtde"] },
  { col: "unit", words: ["unidade", "unid", "un", "ud"] },
  { col: "unit_price", words: ["preco unitario", "p unit", "preco unit", "pu", "unitario", "preco"] },
  { col: "total", words: ["total", "valor", "importancia", "subtotal", "montante"] },
];

function headerCol(cell: string): Col | null {
  const t = normText(cell);
  if (!t) return null;
  for (const h of HEADER_WORDS) if (h.words.some((w) => t === w || t.startsWith(w + " "))) return h.col;
  return null;
}

/** Colunas por posição, quando não há cabeçalho. */
const POSITIONAL: Record<number, Col[]> = {
  2: ["description", "total"],
  3: ["description", "qty", "total"],
  4: ["description", "qty", "unit", "total"],
  5: ["description", "qty", "unit", "unit_price", "total"],
  6: ["chapter", "description", "qty", "unit", "unit_price", "total"],
};

export type PasteResult = { lines: QuoteLine[]; ignored: number; header: boolean };

function splitRow(row: string): string[] {
  const sep = row.includes("\t") ? "\t" : row.includes(";") ? ";" : null;
  const cells = sep ? row.split(sep) : [row];
  return cells.map((c) => c.trim().replace(/^"(.*)"$/, "$1").trim());
}

/** Lê uma tabela copiada do Excel, Numbers ou de um PDF (tabulações ou «;»).
 *  - Se a primeira linha for um cabeçalho, as colunas vêm dele; senão, pela quantidade de colunas.
 *  - Uma linha só com texto (sem números) passa a ser o capítulo das linhas seguintes.
 *  - Linhas de totais («Total», «Subtotal», «IVA») são ignoradas. */
export function parsePastedTable(text: string, newId: () => string): PasteResult {
  const rows = text
    .replace(/\r/g, "")
    .split("\n")
    .map(splitRow)
    .filter((cells) => cells.some((c) => c !== ""));
  if (!rows.length) return { lines: [], ignored: 0, header: false };

  let cols: (Col | null)[] | null = null;
  let start = 0;
  const hdr = rows[0].map(headerCol);
  if (hdr.filter(Boolean).length >= 2 && hdr.includes("description")) {
    cols = hdr;
    start = 1;
  }

  const lines: QuoteLine[] = [];
  let ignored = 0;
  let chapter = "";
  for (let i = start; i < rows.length; i++) {
    const cells = rows[i];
    let filled = cells.filter((c) => c !== "");
    // «2 | Demolições» ou «2. Demolições»: número do capítulo + texto
    if (filled.length === 2 && /^\d+(\.\d+)*\.?$/.test(filled[0]) && num(filled[1]) == null) filled = [filled[1]];
    // linha de capítulo: um só texto sem números
    if (filled.length === 1 && num(filled[0]) == null) {
      const t = normText(filled[0]);
      if (/^(sub)?total|^iva|^valor total/.test(t)) {
        ignored++;
        continue;
      }
      chapter = filled[0].replace(/^[\d.]+\s*[-–.)]?\s*/, "").trim() || filled[0];
      continue;
    }
    const map = cols ?? POSITIONAL[Math.min(cells.length, 6)] ?? null;
    if (!map) {
      ignored++;
      continue;
    }
    const get = (c: Col) => {
      const idx = map.indexOf(c);
      return idx >= 0 && idx < cells.length ? cells[idx] : "";
    };
    let description = get("description");
    // sem cabeçalho e com mais de 6 colunas: as do meio juntam-se à descrição
    if (!cols && cells.length > 6) description = cells.slice(1, cells.length - 4).join(" ");
    const t = normText(description);
    if (/^(sub)?total\b|^iva\b|^valor total|^total geral/.test(t)) {
      ignored++;
      continue;
    }
    const qty = num(get("qty"));
    const unit_price = num(get("unit_price"));
    const total = num(get("total"));
    if (!description && qty == null && total == null) {
      ignored++;
      continue;
    }
    lines.push({
      id: newId(),
      chapter: get("chapter") && !/^[\d.]+$/.test(get("chapter")) ? get("chapter") : chapter,
      description,
      qty,
      unit: parseUnit(get("unit")),
      unit_price,
      total: total ?? (qty != null && unit_price != null ? r2(qty * unit_price) : null),
      job_id: null,
    });
  }
  return { lines, ignored, header: !!cols };
}

/* ---------------- Totais e IVA ---------------- */

/** Valor da linha: o total escrito; se faltar, qtd × preço unitário. */
export function lineValue(l: QuoteLine): number {
  if (l.total != null) return l.total;
  if (l.qty != null && l.unit_price != null) return r2(l.qty * l.unit_price);
  return 0;
}

export type Totals = { base: number; vat: number | null; withVat: number | null };

/** Total sem IVA, IVA e total com IVA. Com IVA «não indicado» ou sem taxa, o IVA fica por saber (null). */
export function quoteTotals(q: Pick<Quote, "lines" | "vat_mode" | "vat_rate">): Totals {
  const sum = r2(q.lines.reduce((t, l) => t + lineValue(l), 0));
  const rate = q.vat_rate != null && q.vat_rate >= 0 ? q.vat_rate / 100 : null;
  if (q.vat_mode === "incluido") {
    if (rate == null) return { base: sum, vat: null, withVat: sum };
    const base = r2(sum / (1 + rate));
    return { base, vat: r2(sum - base), withVat: sum };
  }
  if (q.vat_mode === "excluido" && rate != null) {
    const vat = r2(sum * rate);
    return { base: sum, vat, withVat: r2(sum + vat) };
  }
  return { base: sum, vat: null, withVat: null };
}

export function chapterOf(l: QuoteLine): string {
  return l.chapter.trim() || "Sem capítulo";
}

/* ---------------- Quadro comparativo ---------------- */

/** Medição da planta para um trabalho do separador «Obra». */
export type Measure = { job_id: string; name: string; qty: number; missingH: boolean; unit?: Unit }; // unit: por omissão m²

/** Chave que junta linhas iguais de orçamentos diferentes: o trabalho da Obra, se ligado; senão a descrição. */
export function lineKey(l: QuoteLine): string {
  return l.job_id ? `job:${l.job_id}` : `txt:${normText(l.description)}`;
}

export type Cell = { qty: number | null; unit: Unit | null; value: number; lines: QuoteLine[] };
export type Row = {
  key: string;
  chapter: string;
  label: string;
  job_id: string | null;
  measure: Measure | null;
  cells: (Cell | null)[]; // uma por orçamento, pela ordem dos orçamentos
};
export type ChapterBlock = { chapter: string; rows: Row[]; subtotals: number[] };
export type Comparison = { chapters: ChapterBlock[]; totals: Totals[] };

export function compareQuotes(quotes: Quote[], measures: Measure[]): Comparison {
  const byKey = new Map<string, Row>();
  const order: string[] = [];
  quotes.forEach((q, qi) => {
    for (const l of q.lines) {
      const key = lineKey(l);
      if (!key || key === "txt:") continue;
      let row = byKey.get(key);
      if (!row) {
        const m = l.job_id ? measures.find((x) => x.job_id === l.job_id) ?? null : null;
        row = {
          key,
          chapter: chapterOf(l),
          label: m ? m.name : l.description,
          job_id: l.job_id ?? null,
          measure: m,
          cells: quotes.map(() => null),
        };
        byKey.set(key, row);
        order.push(key);
      }
      const prev = row.cells[qi];
      if (prev) {
        prev.value = r2(prev.value + lineValue(l));
        prev.qty = prev.qty != null && l.qty != null && prev.unit === l.unit ? r2(prev.qty + l.qty) : prev.qty ?? l.qty ?? null;
        prev.lines.push(l);
      } else {
        row.cells[qi] = { qty: l.qty ?? null, unit: l.unit ?? null, value: lineValue(l), lines: [l] };
      }
    }
  });

  const chapters: ChapterBlock[] = [];
  for (const key of order) {
    const row = byKey.get(key)!;
    let block = chapters.find((c) => c.chapter === row.chapter);
    if (!block) {
      block = { chapter: row.chapter, rows: [], subtotals: quotes.map(() => 0) };
      chapters.push(block);
    }
    block.rows.push(row);
    row.cells.forEach((c, i) => {
      if (c) block!.subtotals[i] = r2(block!.subtotals[i] + c.value);
    });
  }
  return { chapters, totals: quotes.map(quoteTotals) };
}

/* ---------------- Alertas ---------------- */

export type AlertKind = "falta" | "qtd_planta" | "qtd_empreiteiros" | "verba" | "iva" | "conta";
export type Alert = { kind: AlertKind; quote_id: string; text: string; question: string };

export const ALERT_LABELS: Record<AlertKind, string> = {
  falta: "Item em falta",
  qtd_planta: "Quantidade diferente da planta",
  qtd_empreiteiros: "Quantidade diferente entre empreiteiros",
  verba: "Verba sem descrição ou sem quantidade",
  iva: "IVA não indicado",
  conta: "Total que não bate certo",
};

const fmt = (v: number, d = 2) =>
  new Intl.NumberFormat("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
const qtyTxt = (v: number, u: Unit | null) => `${fmt(v)}${u ? " " + unitLabel(u) : ""}`;
const eurTxt = (v: number) => `${fmt(v)} €`;
const relDiff = (a: number, b: number) => (Math.max(Math.abs(a), Math.abs(b)) === 0 ? 0 : Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b)));

/** Todos os alertas, pela ordem dos orçamentos. */
export function quoteAlerts(quotes: Quote[], measures: Measure[]): Alert[] {
  const cmp = compareQuotes(quotes, measures);
  const rows = cmp.chapters.flatMap((c) => c.rows);
  const out: Alert[] = [];

  quotes.forEach((q, qi) => {
    // e) IVA não indicado
    if (q.vat_mode === "nao_indicado")
      out.push({
        kind: "iva",
        quote_id: q.id,
        text: "O orçamento não diz se os preços têm IVA.",
        question: "Os preços incluem IVA? Qual é a taxa aplicada?",
      });
    else if (q.vat_rate == null)
      out.push({
        kind: "iva",
        quote_id: q.id,
        text: "Falta a taxa de IVA.",
        question: "Que taxa de IVA se aplica a este orçamento?",
      });

    for (const row of rows) {
      const mine = row.cells[qi];
      // a) item que existe noutro orçamento e falta neste
      if (!mine) {
        if (quotes.length > 1 && row.cells.some((c, j) => j !== qi && c)) {
          const others = quotes
            .map((o, j) => ({ o, j }))
            .filter(({ j }) => j !== qi && row.cells[j])
            .map(({ o, j }) => o.contractor || `Orçamento ${j + 1}`)
            .join(", ");
          out.push({
            kind: "falta",
            quote_id: q.id,
            text: `«${row.label}» (${row.chapter}) aparece em ${others} mas não neste.`,
            question: `O trabalho «${row.label}» está incluído noutro artigo, ou ficou de fora?`,
          });
        }
        continue;
      }
      // b) quantidade vs. planta (trabalhos ligados à Obra, na mesma unidade da medição)
      const mu: Unit = row.measure?.unit ?? "m2";
      if (row.measure && !row.measure.missingH && mine.unit === mu && mu !== "vb" && mine.qty != null && row.measure.qty > 0) {
        if (relDiff(mine.qty, row.measure.qty) > QTY_TOL)
          out.push({
            kind: "qtd_planta",
            quote_id: q.id,
            text: `«${row.label}»: ${qtyTxt(mine.qty, mine.unit)} no orçamento; a planta mede ${qtyTxt(row.measure.qty, mu)}.`,
            question: `Em «${row.label}» indicam ${qtyTxt(mine.qty, mine.unit)}; pelas nossas medições são cerca de ${qtyTxt(
              row.measure.qty,
              mu,
            )}. Como chegaram a essa quantidade?`,
          });
      }
      // c) quantidades diferentes entre empreiteiros (mesma unidade)
      if (mine.qty != null) {
        const diffs = quotes
          .map((o, j) => ({ o, j, c: row.cells[j] }))
          .filter(({ j, c }) => j !== qi && c && c.qty != null && c.unit === mine.unit && relDiff(c.qty, mine.qty!) > QTY_TOL);
        if (diffs.length)
          out.push({
            kind: "qtd_empreiteiros",
            quote_id: q.id,
            text: `«${row.label}»: ${qtyTxt(mine.qty, mine.unit)} aqui; ${diffs
              .map(({ o, j, c }) => `${o.contractor || `Orçamento ${j + 1}`}: ${qtyTxt(c!.qty!, c!.unit)}`)
              .join("; ")}.`,
            question: `Em «${row.label}» indicam ${qtyTxt(mine.qty, mine.unit)}. Podem confirmar a quantidade e o que inclui?`,
          });
      }
    }

    // d) verbas e f) contas — linha a linha
    for (const l of q.lines) {
      const label = l.description.trim() || `linha sem descrição (${chapterOf(l)})`;
      const vbVague = l.unit === "vb" && l.description.trim().length < VB_MIN_DESC;
      const noQty = l.unit !== "vb" && l.qty == null && lineValue(l) > 0;
      if (vbVague || noQty)
        out.push({
          kind: "verba",
          quote_id: q.id,
          text: vbVague ? `Verba global «${label}» (${eurTxt(lineValue(l))}) sem descrição clara.` : `«${label}» tem valor mas não tem quantidade.`,
          question: vbVague
            ? `A verba «${label}» (${eurTxt(lineValue(l))}) inclui o quê, exatamente? Podem discriminar?`
            : `Qual é a quantidade e a unidade de «${label}»?`,
        });
      if (l.total != null && l.qty != null && l.unit_price != null) {
        const calc = r2(l.qty * l.unit_price);
        if (Math.abs(calc - l.total) > TOTAL_TOL)
          out.push({
            kind: "conta",
            quote_id: q.id,
            text: `«${label}»: ${qtyTxt(l.qty, l.unit ?? null)} × ${eurTxt(l.unit_price)} = ${eurTxt(calc)}, mas o total diz ${eurTxt(l.total)}.`,
            question: `Em «${label}», ${qtyTxt(l.qty, l.unit ?? null)} × ${eurTxt(l.unit_price)} dá ${eurTxt(calc)} e o total indicado é ${eurTxt(
              l.total,
            )}. Qual está certo?`,
          });
      }
    }
  });
  return out;
}

/** Texto pronto a colar numa mensagem para o empreiteiro. */
export function questionsText(q: Quote, alerts: Alert[]): string {
  const mine = alerts.filter((a) => a.quote_id === q.id);
  const qs = Array.from(new Set(mine.map((a) => a.question)));
  const who = q.contractor.trim();
  const when = q.quote_date ? ` de ${q.quote_date.split("-").reverse().join("/")}` : "";
  if (!qs.length) return `${who ? `Olá ${who}, ` : ""}obrigado pelo orçamento${when}. Não temos dúvidas por agora.`;
  return [
    `${who ? `Olá ${who}, ` : "Olá, "}obrigado pelo orçamento${when}. Antes de decidirmos, temos estas dúvidas:`,
    "",
    ...qs.map((t, i) => `${i + 1}. ${t}`),
    "",
    "Obrigado.",
  ].join("\n");
}

/** Garante que dados vindos da base de dados (ou do aparelho) têm o formato esperado. */
export function normalizeQuote(raw: unknown): Quote | null {
  const d = (raw ?? {}) as Partial<Quote> & { lines?: unknown };
  if (!d.id || !d.project_id) return null;
  const lines = Array.isArray(d.lines) ? (d.lines as QuoteLine[]) : [];
  const n = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
  return {
    id: String(d.id),
    project_id: String(d.project_id),
    contractor: String(d.contractor ?? ""),
    quote_date: d.quote_date ?? null,
    vat_mode: d.vat_mode === "incluido" || d.vat_mode === "excluido" ? d.vat_mode : "nao_indicado",
    vat_rate: n(d.vat_rate),
    notes: d.notes ?? null,
    lines: lines
      .filter((l) => l && typeof l === "object")
      .map((l) => ({
        id: String(l.id ?? Math.random().toString(36).slice(2, 8)),
        chapter: String(l.chapter ?? ""),
        description: String(l.description ?? ""),
        job_id: l.job_id ?? null,
        qty: n(l.qty),
        unit: parseUnit(l.unit ?? "") ?? null,
        unit_price: n(l.unit_price),
        total: n(l.total),
      })),
    created_at: d.created_at,
    updated_at: d.updated_at,
  };
}
