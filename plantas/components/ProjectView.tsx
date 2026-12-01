"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { folderOf, removeFolder, signedUrls, thumbPathFor } from "@/lib/storage";
import { fmtEur, isLowRes } from "@/lib/raster";
import type { Plan, Project } from "@/lib/types";
import { ImportPlan } from "./ImportPlan";
import { ProjectForm } from "./ProjectForm";
import { TopBar } from "./TopBar";

export function ProjectView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [importing, setImporting] = useState(false);
  // Sem janelas do browser (prompt/confirm): não aparecem em alguns browsers dentro de apps.
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null); // id do piso ou "projeto"
  const [busy, setBusy] = useState(false);

  const [tick, setTick] = useState(0);
  const load = useCallback(() => setTick((t) => t + 1), []);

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
        setProject(p.data as Project | null);
        const list = (pl.data ?? []) as Plan[];
        setPlans(list);
        const paths = list.filter((x) => x.image_path).map((x) => thumbPathFor(x.image_path!));
        const urls = await signedUrls(paths).catch(() => ({}) as Record<string, string>);
        setThumbs(Object.fromEntries(list.map((x) => [x.id, x.image_path ? urls[thumbPathFor(x.image_path)] : ""])));
      } catch (e) {
        setErro(e instanceof Error ? e.message : String(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, tick]);

  function startRename(pl: Plan) {
    setConfirmDelete(null);
    setRenaming(pl.id);
    setRenameValue(pl.floor_name);
  }

  async function saveRename(pl: Plan) {
    const name = renameValue.trim();
    if (!name || name === pl.floor_name) {
      setRenaming(null);
      return;
    }
    setBusy(true);
    const { error } = await supabase().from("plans").update({ floor_name: name }).eq("id", pl.id);
    setBusy(false);
    if (error) setErro(error.message);
    else {
      setRenaming(null);
      load();
    }
  }

  async function deletePlan(pl: Plan) {
    setBusy(true);
    try {
      const path = pl.image_path ?? pl.source_path;
      if (path) await removeFolder(folderOf(path));
      const { error } = await supabase().from("plans").delete().eq("id", pl.id);
      if (error) throw error;
      setConfirmDelete(null);
      load();
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function deleteProject() {
    if (!project) return;
    setBusy(true);
    try {
      for (const pl of plans) {
        const path = pl.image_path ?? pl.source_path;
        if (path) await removeFolder(folderOf(path));
      }
      const { error } = await supabase().from("projects").delete().eq("id", project.id);
      if (error) throw error;
      router.replace("/");
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      setBusy(false);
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

  const nextPosition = plans.length ? Math.max(...plans.map((p) => p.position)) + 1 : 0;

  return (
    <>
      <TopBar crumbs={[{ label: project.name }]} />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-5 p-4">
        {erro && <p className="rounded-md bg-yel px-3 py-2">Erro: {erro}</p>}

        <section className="card p-4">
          {editing ? (
            <ProjectForm
              initial={project}
              submitLabel="Guardar"
              onCancel={() => setEditing(false)}
              onSubmit={async (v) => {
                const { error } = await supabase().from("projects").update(v).eq("id", project.id);
                if (error) throw error;
                setEditing(false);
                load();
              }}
            />
          ) : (
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-bold">{project.name}</h1>
                <p className="text-[14px] text-mut">
                  {[project.address, project.price_eur != null ? fmtEur(Number(project.price_eur)) : null].filter(Boolean).join(" · ") ||
                    "Sem morada nem preço"}
                </p>
                {project.listing_url && (
                  <a href={project.listing_url} target="_blank" rel="noreferrer" className="text-[14px] text-blue underline">
                    Ver anúncio
                  </a>
                )}
                {project.notes && <p className="mt-2 whitespace-pre-wrap text-[14px]">{project.notes}</p>}
              </div>
              {confirmDelete === "projeto" ? (
                <div className="grid w-full gap-2 rounded-md bg-yel p-3 text-[14px]">
                  <p>Apagar o projeto, com todos os pisos e ficheiros? Não dá para desfazer.</p>
                  <div className="flex gap-2">
                    <button className="btn btn-danger" onClick={deleteProject} disabled={busy}>
                      {busy ? "A apagar…" : "Sim, apagar"}
                    </button>
                    <button className="btn" onClick={() => setConfirmDelete(null)} disabled={busy}>
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button className="btn" onClick={() => setEditing(true)}>
                    Editar
                  </button>
                  <button className="btn btn-danger" onClick={() => setConfirmDelete("projeto")}>
                    Apagar
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card flex flex-wrap items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">Renovação</h2>
            <p className="text-[14px] text-mut">Orçamentos de empreiteiros: comparar entre si e com as medições da planta.</p>
          </div>
          <Link className="btn" href={`/projetos/${project.id}/renovacao`}>
            Orçamentos →
          </Link>
        </section>

        <section className="grid gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold">Pisos</h2>
            {!importing && (
              <button className="btn btn-pri ml-auto" onClick={() => setImporting(true)}>
                + Importar planta
              </button>
            )}
          </div>

          {importing && (
            <ImportPlan
              projectId={project.id}
              nextPosition={nextPosition}
              onCancel={() => setImporting(false)}
              onDone={() => {
                setImporting(false);
                load();
              }}
            />
          )}

          {plans.length === 0 && !importing && (
            <div className="card p-6 text-center text-mut">Ainda não há plantas. Importa uma imagem ou um PDF.</div>
          )}

          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {plans.map((pl) => {
              const low = pl.image_w && pl.image_h ? isLowRes(pl.image_w, pl.image_h) : false;
              return (
                <li key={pl.id} className="card overflow-hidden">
                  <Link href={`/projetos/${project.id}/pisos/${pl.id}`} className="block">
                    <div className="flex aspect-[4/3] items-center justify-center border-b border-rule bg-white">
                      {thumbs[pl.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={thumbs[pl.id]} alt={`Planta ${pl.floor_name}`} className="h-full w-full object-contain" />
                      ) : (
                        <span className="text-[13px] text-mut">Sem imagem</span>
                      )}
                    </div>
                  </Link>
                  <div className="grid gap-1 p-3">
                    <Link href={`/projetos/${project.id}/pisos/${pl.id}`} className="font-semibold hover:underline">
                      {pl.floor_name}
                    </Link>
                    <p className="truncate text-[13px] text-mut">
                      {pl.source_name}
                      {pl.source_page ? ` · pág. ${pl.source_page}` : ""}
                      {pl.image_w ? ` · ${pl.image_w} × ${pl.image_h} px` : ""}
                    </p>
                    {low && <p className="w-fit rounded bg-yel px-2 text-[12px]">Resolução baixa</p>}
                    {renaming === pl.id ? (
                      <form
                        className="mt-1 grid gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          saveRename(pl);
                        }}
                      >
                        <label className="label" htmlFor={`nome-${pl.id}`}>
                          Nome do piso
                        </label>
                        <input
                          id={`nome-${pl.id}`}
                          className="field"
                          autoFocus
                          value={renameValue}
                          onChange={(e) => setRenameValue(e.target.value)}
                        />
                        <div className="flex gap-2">
                          <button className="btn btn-pri" disabled={busy || !renameValue.trim()}>
                            {busy ? "A guardar…" : "Guardar"}
                          </button>
                          <button type="button" className="btn" onClick={() => setRenaming(null)} disabled={busy}>
                            Cancelar
                          </button>
                        </div>
                      </form>
                    ) : confirmDelete === pl.id ? (
                      <div className="mt-1 grid gap-2 rounded-md bg-yel p-3 text-[14px]">
                        <p>Apagar este piso e os ficheiros da planta? Não dá para desfazer.</p>
                        <div className="flex gap-2">
                          <button className="btn btn-danger" onClick={() => deletePlan(pl)} disabled={busy}>
                            {busy ? "A apagar…" : "Sim, apagar"}
                          </button>
                          <button className="btn" onClick={() => setConfirmDelete(null)} disabled={busy}>
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-1 flex gap-2">
                        <button className="btn" onClick={() => startRename(pl)}>
                          Mudar nome
                        </button>
                        <button
                          className="btn btn-danger"
                          onClick={() => {
                            setRenaming(null);
                            setConfirmDelete(pl.id);
                          }}
                        >
                          Apagar
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
    </>
  );
}
