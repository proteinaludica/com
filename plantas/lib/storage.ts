"use client";

import { BUCKET, supabase } from "./supabase/client";

/** Pasta comum para os ficheiros novos (a app não tem login). */
export const SHARED_FOLDER = "partilhado";

/** Pasta de um piso no Storage: partilhado/<projeto>/<piso>/. Os pisos antigos continuam na pasta antiga (o caminho está gravado na base de dados). */
export function planFolder(projectId: string, planId: string): string {
  return `${SHARED_FOLDER}/${projectId}/${planId}`;
}

export function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

export function thumbPathFor(imagePath: string): string {
  return `${folderOf(imagePath)}/miniatura.jpg`;
}

/** URLs temporários (1 hora) para vários ficheiros privados. */
export async function signedUrls(paths: string[], seconds = 3600): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};
  const { data, error } = await supabase().storage.from(BUCKET).createSignedUrls(unique, seconds);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const d of data ?? []) if (d.path && d.signedUrl) out[d.path] = d.signedUrl;
  return out;
}

export async function upload(path: string, blob: Blob, contentType: string): Promise<void> {
  const { error } = await supabase().storage.from(BUCKET).upload(path, blob, { contentType, upsert: true });
  if (error) throw error;
}

/** Apaga todos os ficheiros de uma pasta (um nível, que é como guardamos os pisos). */
export async function removeFolder(folder: string): Promise<void> {
  const sb = supabase();
  const { data, error } = await sb.storage.from(BUCKET).list(folder, { limit: 100 });
  if (error) throw error;
  const paths = (data ?? []).filter((f) => f.id).map((f) => `${folder}/${f.name}`);
  if (paths.length) {
    const { error: e2 } = await sb.storage.from(BUCKET).remove(paths);
    if (e2) throw e2;
  }
}
