import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Task } from "./types";

export type CardFile = { name: string; url: string; created_at: string | null };
const bucket = () => supabase.storage.from("task-files");
export const isImage = (name: string) => /\.(png|jpe?g|gif|webp|avif|bmp)$/i.test(name);
export const downloadUrl = (f: CardFile) => `${f.url}&download=${encodeURIComponent(f.name)}`;

// Private files need temporary links. Each is reused for 50 minutes, so pictures are not downloaded again on every refresh.
const cache = new Map<string, { url: string; until: number }>();
async function signedUrls(paths: string[]) {
  const missing = paths.filter((p) => (cache.get(p)?.until ?? 0) < Date.now());
  if (missing.length) {
    const { data } = await bucket().createSignedUrls(missing, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl && !d.error) cache.set(d.path, { url: d.signedUrl, until: Date.now() + 3000000 });
  }
  return (path: string) => cache.get(path)?.url ?? "";
}

/** Cover picture links for the cards on a board. */
export function useCovers(tasks: Task[]) {
  const [urls, setUrls] = useState<Record<string, string>>({}), key = tasks.filter((t) => t.cover).map((t) => `${t.id}/${t.cover}`).sort().join("\n");
  useEffect(() => {
    let live = true;
    const paths = key ? key.split("\n") : [];
    signedUrls(paths).then((get) => { if (live) setUrls(Object.fromEntries(paths.map((p) => [p, get(p)]))); });
    return () => { live = false; };
  }, [key]);
  return (t: Task) => (t.cover ? urls[`${t.id}/${t.cover}`] : "") || "";
}

/** The attachments of one card, newest first. */
export function useCardFiles(taskId?: string) {
  const [files, setFiles] = useState<CardFile[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!taskId) return;
    const { data, error } = await bucket().list(taskId, { limit: 1000 });
    if (error) { setError(error.message); return; }
    const get = await signedUrls(data.map((x) => `${taskId}/${x.name}`));
    setFiles(data.map((x) => ({ name: x.name, created_at: x.created_at ?? null, url: get(`${taskId}/${x.name}`) })).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? "")));
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  /** Returns the stored names of the files that were uploaded. */
  async function upload(list: File[]) {
    const done: string[] = [], failed: string[] = [];
    setBusy(true); setError("");
    for (const file of list) {
      const name = file.name.replace(/[^\w.\-() ]/g, "_"), { error } = await bucket().upload(`${taskId}/${name}`, file);
      if (error) failed.push(`${file.name}: ${error.message}`); else done.push(name);
    }
    await load(); setError(failed.join(". ")); setBusy(false);
    return done;
  }
  async function remove(name: string) {
    const { data, error } = await bucket().remove([`${taskId}/${name}`]);
    cache.delete(`${taskId}/${name}`);
    await load();
    const problem = error?.message ?? (data?.length ? "" : "You do not have permission to remove this file.");
    setError(problem);
    return !problem;
  }
  return { files, busy, error, upload, remove };
}
