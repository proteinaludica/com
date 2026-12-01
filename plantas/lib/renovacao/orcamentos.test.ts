import { describe, expect, it } from "vitest";
import {
  compareQuotes,
  lineValue,
  normalizeQuote,
  num,
  parsePastedTable,
  parseUnit,
  questionsText,
  quoteAlerts,
  quoteTotals,
  type Measure,
  type Quote,
  type QuoteLine,
} from "./orcamentos";
import { measuresFrom } from "./medicoes";
import { DEFAULT_WORKS } from "../geometry/obra";

let n = 0;
const id = () => `l${++n}`;
const line = (p: Partial<QuoteLine>): QuoteLine => ({ id: id(), chapter: "", description: "", ...p });
const quote = (p: Partial<Quote>): Quote => ({ id: "q", project_id: "p", contractor: "", vat_mode: "excluido", vat_rate: 22, lines: [], ...p });

describe("números e unidades", () => {
  it("lê números à portuguesa", () => {
    expect(num("1 234,56")).toBe(1234.56);
    expect(num("1.234,56 €")).toBe(1234.56);
    expect(num("1 234,5")).toBe(1234.5);
    expect(num("12.000")).toBe(12000);
    expect(num("4,96")).toBe(4.96);
    expect(num("22%")).toBe(22);
    expect(num("")).toBeNull();
    expect(num("abc")).toBeNull();
  });
  it("lê unidades escritas de várias formas", () => {
    expect(parseUnit("m2")).toBe("m2");
    expect(parseUnit("M²")).toBe("m2");
    expect(parseUnit("m.l.")).toBe("ml");
    expect(parseUnit("Un.")).toBe("un");
    expect(parseUnit("vg")).toBe("vb");
    expect(parseUnit("Verba")).toBe("vb");
    expect(parseUnit("kg")).toBeNull();
  });
});

describe("colar tabela", () => {
  it("usa o cabeçalho e aceita tabulações", () => {
    const txt = [
      "Capítulo\tDescrição\tQtd\tUn.\tPreço unitário\tTotal",
      "Pinturas\tPintura de paredes\t120,5\tm2\t8,00\t964,00",
      "Pinturas\tPintura de tetos\t60\tm2\t9\t540",
    ].join("\n");
    const r = parsePastedTable(txt, id);
    expect(r.header).toBe(true);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ chapter: "Pinturas", description: "Pintura de paredes", qty: 120.5, unit: "m2", unit_price: 8, total: 964 });
  });
  it("sem cabeçalho: colunas pela posição, capítulos em linhas só de texto, ignora totais", () => {
    const txt = [
      "1. Demolições",
      "Remoção de azulejo;14;m2;12;168",
      "Remoção de loiças;1;vb;;250",
      "2;Revestimentos",
      "Azulejo cozinha;18;m2;35;630",
      "Subtotal;;;;1048",
      "IVA 22%;;;;230,56",
    ].join("\n");
    const r = parsePastedTable(txt, id);
    expect(r.header).toBe(false);
    expect(r.lines.map((l) => l.chapter)).toEqual(["Demolições", "Demolições", "Revestimentos"]);
    expect(r.lines[1]).toMatchObject({ unit: "vb", total: 250, unit_price: null });
    expect(r.ignored).toBe(2);
  });
  it("calcula o total quando só há quantidade e preço", () => {
    const r2 = parsePastedTable("Descrição\tQtd\tUn\tPreço\tTotal\nRodapé\t20\tml\t6,5\t", id);
    expect(r2.lines[0].total).toBe(130);
  });
  it("códigos de artigo na 1.ª coluna não passam a capítulo", () => {
    const r = parsePastedTable("Pinturas\n1.1;Pintura de paredes;100;m2;8;800", id);
    expect(r.lines[0].chapter).toBe("Pinturas");
  });
});

describe("totais e IVA", () => {
  const lines = [line({ total: 1000 }), line({ qty: 10, unit_price: 20 })];
  it("preços sem IVA", () => {
    expect(quoteTotals({ lines, vat_mode: "excluido", vat_rate: 22 })).toEqual({ base: 1200, vat: 264, withVat: 1464 });
  });
  it("preços com IVA incluído", () => {
    expect(quoteTotals({ lines, vat_mode: "incluido", vat_rate: 22 })).toEqual({ base: 983.61, vat: 216.39, withVat: 1200 });
  });
  it("IVA não indicado ou sem taxa: IVA por saber", () => {
    expect(quoteTotals({ lines, vat_mode: "nao_indicado", vat_rate: 22 })).toEqual({ base: 1200, vat: null, withVat: null });
    expect(quoteTotals({ lines, vat_mode: "excluido", vat_rate: null })).toEqual({ base: 1200, vat: null, withVat: null });
  });
  it("valor da linha", () => {
    expect(lineValue(line({ total: 5 }))).toBe(5);
    expect(lineValue(line({ qty: 2.5, unit_price: 3 }))).toBe(7.5);
    expect(lineValue(line({}))).toBe(0);
  });
});

describe("quadro comparativo", () => {
  const measures: Measure[] = [{ job_id: "azulejo", name: "Revestimento de paredes (azulejo)", qty: 20, missingH: false }];
  const a = quote({
    id: "a",
    contractor: "Silva",
    lines: [
      line({ chapter: "Revestimentos", description: "Azulejo", job_id: "azulejo", qty: 20, unit: "m2", total: 600 }),
      line({ chapter: "Pinturas", description: "Pintura de paredes", qty: 100, unit: "m2", total: 800 }),
    ],
  });
  const b = quote({
    id: "b",
    contractor: "Costa",
    lines: [line({ chapter: "Revestimentos", description: "Azulejo cozinha e WC", job_id: "azulejo", qty: 26, unit: "m2", total: 700 })],
  });
  it("junta pelo trabalho da Obra e pela descrição", () => {
    const c = compareQuotes([a, b], measures);
    expect(c.chapters.map((x) => x.chapter)).toEqual(["Revestimentos", "Pinturas"]);
    const az = c.chapters[0].rows[0];
    expect(az.label).toBe("Revestimento de paredes (azulejo)");
    expect(az.measure?.qty).toBe(20);
    expect(az.cells.map((x) => x?.qty)).toEqual([20, 26]);
    expect(c.chapters[0].subtotals).toEqual([600, 700]);
    expect(c.chapters[1].rows[0].cells[1]).toBeNull();
  });

  it("os 6 alertas", () => {
    const c = quote({
      id: "c",
      contractor: "Sousa",
      vat_mode: "nao_indicado",
      lines: [
        line({ chapter: "Revestimentos", description: "Azulejo", job_id: "azulejo", qty: 20, unit: "m2", total: 600 }),
        line({ chapter: "Pinturas", description: "Pintura de paredes", qty: 100, unit: "m2", total: 800 }),
        line({ chapter: "Diversos", description: "Diversos", unit: "vb", total: 1200 }),
        line({ chapter: "Diversos", description: "Rodapé em madeira", unit: "ml", total: 300 }),
        line({ chapter: "Diversos", description: "Portas interiores", qty: 5, unit: "un", unit_price: 250, total: 1500 }),
      ],
    });
    const al = quoteAlerts([a, b, c], measures);
    const of = (q: string, k: string) => al.filter((x) => x.quote_id === q && x.kind === k);
    // a) Costa não tem pintura
    expect(of("b", "falta").some((x) => x.text.includes("Pintura de paredes") && x.text.includes("Silva, Sousa"))).toBe(true);
    // b) Costa: 26 m² vs 20 m² da planta (30 %)
    expect(of("b", "qtd_planta")).toHaveLength(1);
    expect(of("a", "qtd_planta")).toHaveLength(0);
    // c) Silva vs Costa no azulejo
    expect(of("a", "qtd_empreiteiros")).toHaveLength(1);
    // d) verba curta e linha sem quantidade
    expect(of("c", "verba")).toHaveLength(2);
    // e) IVA
    expect(of("c", "iva")).toHaveLength(1);
    expect(of("a", "iva")).toHaveLength(0);
    // f) 5 × 250 = 1250 ≠ 1500
    expect(of("c", "conta")).toHaveLength(1);
    expect(of("c", "conta")[0].text).toContain("1250,00 €");
  });

  it("diferença até 10 % não é assinalada; sem pé direito não compara com a planta", () => {
    const q1 = quote({ id: "x", lines: [line({ description: "Azulejo", job_id: "azulejo", qty: 21.5, unit: "m2", total: 1 })] });
    expect(quoteAlerts([q1], measures).filter((x) => x.kind === "qtd_planta")).toHaveLength(0);
    const q2 = quote({ id: "y", lines: [line({ description: "Azulejo", job_id: "azulejo", qty: 40, unit: "m2", total: 1 })] });
    expect(quoteAlerts([q2], [{ ...measures[0], missingH: true }]).filter((x) => x.kind === "qtd_planta")).toHaveLength(0);
  });

  it("perguntas prontas a colar", () => {
    const c = quote({ id: "c", contractor: "Sousa", quote_date: "2026-12-01", vat_mode: "nao_indicado", lines: [] });
    const t = questionsText(c, quoteAlerts([c], []));
    expect(t).toContain("Olá Sousa");
    expect(t).toContain("01/12/2026");
    expect(t).toContain("1. Os preços incluem IVA?");
    const ok = quote({ id: "d", contractor: "", lines: [] });
    expect(questionsText(ok, [])).toContain("Não temos dúvidas");
  });
});

describe("dados", () => {
  it("normaliza o que vem da base de dados", () => {
    const q = normalizeQuote({ id: "1", project_id: "p", vat_mode: "x", vat_rate: "22", lines: [{ description: "A", qty: "3", unit: "M2" }, null] });
    expect(q).toMatchObject({ contractor: "", vat_mode: "nao_indicado", vat_rate: 22 });
    expect(q!.lines[0]).toMatchObject({ qty: 3, unit: "m2", chapter: "" });
    expect(normalizeQuote({})).toBeNull();
  });
  it("medições somam pisos e deixam o exterior de fora", () => {
    const sq = (x: number): [number, number][] => [
      [x, 0],
      [x + 4, 0],
      [x + 4, 3],
      [x, 3],
    ];
    const floor = (type: string) => ({ floorH: 2.5, data: { rooms: [{ id: "r", type, pts: sq(0) }], els: [] } });
    const m = measuresFrom([floor("sala"), floor("sala"), floor("ext")], DEFAULT_WORKS);
    expect(m.find((x) => x.job_id === "pavimento")?.qty).toBe(24);
    expect(m.find((x) => x.job_id === "pint_paredes")?.qty).toBe(70);
  });
});
