/* Guardar orçamentos: na tabela «quotes»; enquanto a tabela não existir (preview antes do «merge tu»),
   ficam só neste aparelho (localStorage) e a página avisa. */
import { supabase } from "@/lib/supabase/client";
import { normalizeQuote, type Quote } from "./orcamentos";

const key = (projectId: string) => `plantas:orcamentos:${projectId}`;

/** A tabela ainda não foi criada na base de dados. */
function isMissingTable(e: { code?: string; message?: string } | null): boolean {
  if (!e) return false;
  return e.code === "PGRST205" || e.code === "42P01" || /quotes/.test(e.message ?? "") && /(schema cache|does not exist|not find)/i.test(e.message ?? "");
}

function readLocal(projectId: string): Quote[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key(projectId)) ?? "[]");
    return Array.isArray(raw) ? (raw.map(normalizeQuote).filter(Boolean) as Quote[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(projectId: string, list: Quote[]) {
  try {
    localStorage.setItem(key(projectId), JSON.stringify(list));
  } catch {
    /* sem espaço ou modo privado: fica só em memória */
  }
}

export type QuoteStore = {
  local: boolean; // true = só neste aparelho
  list: () => Promise<Quote[]>;
  save: (q: Quote) => Promise<Quote>;
  remove: (id: string) => Promise<void>;
};

export async function openQuoteStore(projectId: string): Promise<{ store: QuoteStore; quotes: Quote[] }> {
  const sb = supabase();
  const first = await sb.from("quotes").select("*").eq("project_id", projectId).order("created_at");
  if (first.error && !isMissingTable(first.error)) throw first.error;

  if (first.error) {
    const store: QuoteStore = {
      local: true,
      list: async () => readLocal(projectId),
      save: async (q) => {
        const now = new Date().toISOString();
        const list = readLocal(projectId);
        const i = list.findIndex((x) => x.id === q.id);
        const row = { ...q, created_at: q.created_at ?? now, updated_at: now };
        if (i >= 0) list[i] = row;
        else list.push(row);
        writeLocal(projectId, list);
        return row;
      },
      remove: async (id) => writeLocal(projectId, readLocal(projectId).filter((x) => x.id !== id)),
    };
    return { store, quotes: readLocal(projectId) };
  }

  const store: QuoteStore = {
    local: false,
    list: async () => {
      const r = await sb.from("quotes").select("*").eq("project_id", projectId).order("created_at");
      if (r.error) throw r.error;
      return (r.data ?? []).map(normalizeQuote).filter(Boolean) as Quote[];
    },
    save: async (q) => {
      const row = {
        id: q.id,
        project_id: projectId,
        contractor: q.contractor,
        quote_date: q.quote_date || null,
        vat_mode: q.vat_mode,
        vat_rate: q.vat_rate ?? null,
        notes: q.notes ?? null,
        lines: q.lines,
      };
      const r = await sb.from("quotes").upsert(row).select("*").single();
      if (r.error) throw r.error;
      return normalizeQuote(r.data)!;
    },
    remove: async (id) => {
      const r = await sb.from("quotes").delete().eq("id", id);
      if (r.error) throw r.error;
    },
  };
  return { store, quotes: (first.data ?? []).map(normalizeQuote).filter(Boolean) as Quote[] };
}
