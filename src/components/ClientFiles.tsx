"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Client } from "@/lib/types";

const SECTIONS = [["strategy", "Marketing strategy"], ["design_guide", "Design guide"], ["brand_guidelines", "Brand guidelines"], ["other", "Logos and other files"]];

export default function ClientFiles({ client, canEdit }: { client: Client; canEdit: boolean }) {
  const links = String(client.drive_links ?? "").split(/\s+/).filter(Boolean);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {SECTIONS.map(([key, title]) => <Section key={key} clientId={client.id} folder={key} title={title} text={client[key]} canEdit={canEdit} />)}
      <section className="card"><h2 className="mb-2 font-bold">Google Drive links</h2>{!links.length && <p className="label">None yet.</p>}
        {links.map((l, i) => /^https?:\/\//i.test(l) ? <a key={i} className="block break-all text-sm underline decoration-brand decoration-2" href={l} target="_blank" rel="noopener noreferrer">{l}</a> : <span key={i} className="text-sm">{l} </span>)}</section>
      <section className="card"><h2 className="mb-2 font-bold">Important notes</h2><p className="text-sm whitespace-pre-wrap">{client.notes || "None yet."}</p></section>
    </div>
  );
}

function Section({ clientId, folder, title, text, canEdit }: { clientId: string; folder: string; title: string; text?: string | null; canEdit: boolean }) {
  const [files, setFiles] = useState<string[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const store = supabase.storage.from("client-files"), base = `${clientId}/${folder}`;
  const load = useCallback(async () => {
    const { data, error } = await supabase.storage.from("client-files").list(base, { limit: 1000 });
    if (error) setError(error.message); else setFiles(data.map((x) => x.name));
  }, [base]);
  useEffect(() => { load(); }, [load]);
  async function upload(input: HTMLInputElement) {
    const chosen = [...(input.files ?? [])], failed: string[] = [];
    setBusy(true); setError("");
    for (const file of chosen) {
      const { error } = await store.upload(`${base}/${file.name.replace(/[^\w.\- ]/g, "_")}`, file);
      if (error) failed.push(`${file.name}: ${error.message}`);
    }
    input.value = ""; await load(); setError(failed.join(". ")); setBusy(false);
  }
  async function download(name: string) {
    const { data, error } = await store.createSignedUrl(`${base}/${name}`, 60, { download: true });
    if (error) setError(error.message); else window.location.assign(data.signedUrl);
  }
  async function remove(name: string) {
    if (!confirm(`Permanently delete ${name}?`)) return;
    const { error } = await store.remove([`${base}/${name}`]);
    if (error) setError(error.message);
    load();
  }
  return (
    <section className="card" aria-label={title}>
      <div className="mb-2 flex items-center justify-between gap-2"><h2 className="font-bold">{title}</h2>
        {canEdit && <label className="btn cursor-pointer focus-within:outline-2">{busy ? "Uploading" : "Upload files"}<input type="file" multiple className="sr-only" disabled={busy} onChange={(e) => upload(e.target)} /></label>}</div>
      {folder !== "other" && <p className="mb-2 text-sm break-words whitespace-pre-wrap">{text || <span className="text-neutral-500">Nothing written yet.</span>}</p>}
      {files.map((name) => <div key={name} className="flex items-center gap-2 border-t border-neutral-200 py-2 text-sm dark:border-neutral-800"><button className="min-w-0 flex-1 truncate text-left font-semibold underline decoration-brand decoration-2" onClick={() => download(name)}>{name}</button>
        {canEdit && <button className="px-2 text-red-600" aria-label={`Delete ${name}`} onClick={() => remove(name)}>Delete</button>}</div>)}
      {!files.length && <p className="label">No files yet.</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
