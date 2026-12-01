"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { supabase } from "@/lib/supabase/client";
import { imageSize, makeThumb, openPdf, renderPdfPage } from "@/lib/importer";
import { fileKind, isLowRes, LOW_RES_LONG_SIDE, type FileKind } from "@/lib/raster";
import { planFolder, upload } from "@/lib/storage";

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_PREVIEW_PAGES = 40;

type PagePreview = { n: number; url: string };

export function ImportPlan({
  projectId,
  nextPosition,
  onDone,
  onCancel,
}: {
  projectId: string;
  nextPosition: number;
  onDone: () => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [kind, setKind] = useState<FileKind | null>(null);
  const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pages, setPages] = useState<PagePreview[]>([]);
  const [page, setPage] = useState(1);
  const [floor, setFloor] = useState(`Piso ${nextPosition}`);
  const [estado, setEstado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      pages.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, [pages]);

  async function choose(f: File | undefined) {
    setErro(null);
    setPdf(null);
    setPages([]);
    setImgDims(null);
    setPage(1);
    if (!f) return;
    const k = fileKind(f.name, f.type);
    if (!k) {
      setErro("Formato não suportado. Usa PNG, JPG ou PDF.");
      return;
    }
    if (f.size > MAX_BYTES) {
      setErro("O ficheiro tem mais de 50 MB.");
      return;
    }
    setFile(f);
    setKind(k);
    try {
      if (k === "pdf") {
        setEstado("A abrir o PDF…");
        const doc = await openPdf(f);
        setPdf(doc);
        const n = Math.min(doc.numPages, MAX_PREVIEW_PAGES);
        const previews: PagePreview[] = [];
        for (let i = 1; i <= n; i++) {
          setEstado(`A preparar as páginas (${i} de ${n})…`);
          const r = await renderPdfPage(doc, i, { preview: true, longSide: 260 });
          previews.push({ n: i, url: URL.createObjectURL(r.blob) });
          setPages([...previews]);
        }
        setEstado(null);
      } else {
        setImgDims(await imageSize(f));
      }
    } catch (e) {
      setEstado(null);
      setErro("Não foi possível ler o ficheiro: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  async function importar() {
    if (!file || !kind) return;
    setBusy(true);
    setErro(null);
    try {
      const planId = crypto.randomUUID();
      const folder = planFolder(projectId, planId);
      const ext = kind === "jpg" ? "jpg" : kind;
      const sourcePath = `${folder}/original.${ext}`;
      let image: Blob = file;
      let dims = imgDims;
      let imagePath = sourcePath;

      if (kind === "pdf") {
        if (!pdf) throw new Error("PDF não carregado.");
        setEstado(`A desenhar a página ${page} em alta resolução…`);
        const r = await renderPdfPage(pdf, page);
        image = r.blob;
        dims = { w: r.w, h: r.h };
        imagePath = `${folder}/imagem.png`;
      }
      if (!dims) dims = await imageSize(image);

      setEstado("A criar a miniatura…");
      const thumb = await makeThumb(image);

      setEstado("A enviar o ficheiro original…");
      await upload(sourcePath, file, kind === "pdf" ? "application/pdf" : kind === "png" ? "image/png" : "image/jpeg");
      if (imagePath !== sourcePath) {
        setEstado("A enviar a imagem…");
        await upload(imagePath, image, "image/png");
      }
      await upload(`${folder}/miniatura.jpg`, thumb, "image/jpeg");

      setEstado("A guardar…");
      const { error } = await supabase()
        .from("plans")
        .insert({
          id: planId,
          project_id: projectId,
          floor_name: floor.trim() || `Piso ${nextPosition}`,
          position: nextPosition,
          source_path: sourcePath,
          source_name: file.name,
          source_page: kind === "pdf" ? page : null,
          image_path: imagePath,
          image_w: dims.w,
          image_h: dims.h,
        });
      if (error) throw error;
      await supabase().from("projects").update({ updated_at: new Date().toISOString() }).eq("id", projectId);
      setEstado(null);
      onDone();
    } catch (e) {
      setEstado(null);
      setErro("A importação falhou: " + (e instanceof Error ? e.message : String(e)));
      setBusy(false);
    }
  }

  const lowRes = imgDims ? isLowRes(imgDims.w, imgDims.h) : false;

  return (
    <div className="card grid gap-4 p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Importar planta</h2>
        <button className="btn ml-auto" onClick={onCancel} disabled={busy}>
          Cancelar
        </button>
      </div>

      <div>
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
          className="sr-only"
          onChange={(e) => choose(e.target.files?.[0])}
        />
        <button className="btn" onClick={() => inputRef.current?.click()} disabled={busy}>
          {file ? "Escolher outro ficheiro" : "Escolher ficheiro (PNG, JPG ou PDF)"}
        </button>
        {file && (
          <p className="mt-2 text-[14px]">
            <b>{file.name}</b> <span className="text-mut">· {(file.size / 1024 / 1024).toFixed(1).replace(".", ",")} MB</span>
            {imgDims && (
              <span className="text-mut">
                {" "}
                · {imgDims.w} × {imgDims.h} px
              </span>
            )}
          </p>
        )}
        {lowRes && (
          <p className="mt-2 rounded-md bg-yel px-3 py-2 text-[14px]">
            Resolução baixa: o lado maior tem menos de {LOW_RES_LONG_SIDE} px. As cotas podem ficar ilegíveis. Se tiveres o PDF ou uma
            imagem maior, usa-a.
          </p>
        )}
      </div>

      {kind === "pdf" && pages.length > 0 && (
        <div>
          <p className="label">
            Escolhe a página
            {pdf && pdf.numPages > MAX_PREVIEW_PAGES ? ` (mostro as primeiras ${MAX_PREVIEW_PAGES} de ${pdf.numPages})` : ""}
          </p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {pages.map((p) => (
              <li key={p.n}>
                <button
                  type="button"
                  onClick={() => setPage(p.n)}
                  aria-pressed={page === p.n}
                  className={`block w-full overflow-hidden rounded-md border-2 bg-white ${page === p.n ? "border-blue" : "border-rule"}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={`Página ${p.n}`} className="aspect-[3/4] w-full object-contain" />
                  <span className="block py-1 text-center text-[12px] text-ink">Página {p.n}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {file && (
        <div className="max-w-xs">
          <label className="label" htmlFor="floor">
            Nome do piso
          </label>
          <input id="floor" className="field" value={floor} onChange={(e) => setFloor(e.target.value)} />
        </div>
      )}

      {estado && <p className="text-[14px] text-mut">{estado}</p>}
      {erro && <p className="rounded-md bg-yel px-3 py-2 text-[14px]">{erro}</p>}

      {file && (
        <div>
          <button className="btn btn-pri" onClick={importar} disabled={busy || (kind === "pdf" && pages.length === 0)}>
            {busy ? "A importar…" : "Importar"}
          </button>
        </div>
      )}
    </div>
  );
}
