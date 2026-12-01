"use client";

import { useState } from "react";
import { fmtNumber, parsePtNumber } from "@/lib/raster";
import type { Project } from "@/lib/types";

export type ProjectInput = Pick<Project, "name" | "address" | "listing_url" | "price_eur" | "notes">;

export function ProjectForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial?: Partial<ProjectInput>;
  submitLabel: string;
  onSubmit: (v: ProjectInput) => Promise<void>;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [address, setAddress] = useState(initial?.address ?? "");
  const [url, setUrl] = useState(initial?.listing_url ?? "");
  const [price, setPrice] = useState(initial?.price_eur != null ? fmtNumber(Number(initial.price_eur), 0) : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    const priceN = price.trim() ? parsePtNumber(price) : null;
    if (price.trim() && priceN == null) {
      setErro("O preço não é um número válido.");
      return;
    }
    let link = url.trim();
    if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        address: address.trim() || null,
        listing_url: link || null,
        price_eur: priceN,
        notes: notes.trim() || null,
      });
    } catch (err) {
      setErro(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-3">
      <div>
        <label className="label" htmlFor="pname">
          Nome do imóvel *
        </label>
        <input
          id="pname"
          className="field"
          required
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: T3 Beco Madureira"
        />
      </div>
      <div>
        <label className="label" htmlFor="paddr">
          Morada
        </label>
        <input id="paddr" className="field" value={address} onChange={(e) => setAddress(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
        <div>
          <label className="label" htmlFor="purl">
            Link do anúncio
          </label>
          <input id="purl" className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" />
        </div>
        <div>
          <label className="label" htmlFor="pprice">
            Preço (€)
          </label>
          <input
            id="pprice"
            className="field text-right"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="700 000"
          />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="pnotes">
          Notas
        </label>
        <textarea id="pnotes" className="field min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      {erro && <p className="rounded-md bg-yel px-3 py-2 text-[14px]">{erro}</p>}
      <div className="flex gap-2">
        <button className="btn btn-pri" disabled={busy || !name.trim()}>
          {busy ? "A guardar…" : submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
