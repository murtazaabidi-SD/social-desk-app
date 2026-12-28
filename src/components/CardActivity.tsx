"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { isManager, Profile, ROLES, Task } from "@/lib/types";
import { useMe } from "./Shell";

type CardLink = { id: string; title: string; url: string };
type Comment = { id: string; author_id: string; body: string; tagged: string[]; created_at: string };

/** Finds "@Full Name" in the text. Longer names first, so "@Ali Khan" does not also tag "Ali". */
function findTagged(text: string, people: Profile[]) {
  let rest = text.toLowerCase();
  const found: string[] = [];
  for (const p of [...people].sort((a, b) => b.full_name.length - a.full_name.length)) {
    const tag = "@" + p.full_name.toLowerCase();
    if (p.full_name && rest.includes(tag)) { found.push(p.id); rest = rest.replaceAll(tag, " "); }
  }
  return found;
}

export function Links({ taskId, mayEdit }: { taskId: string; mayEdit: boolean }) {
  const [links, setLinks] = useState<CardLink[]>([]), [title, setTitle] = useState(""), [url, setUrl] = useState(""), [error, setError] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("card_links").select("*").eq("task_id", taskId).order("created_at");
    if (error) setError(error.message); else setLinks(data as CardLink[]);
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  async function add(e: FormEvent) {
    e.preventDefault(); setError("");
    const full = /^https?:\/\//i.test(url.trim()) ? url.trim() : "https://" + url.trim();
    if (!URL.canParse(full)) { setError("That does not look like a link."); return; }
    const { error } = await supabase.from("card_links").insert({ task_id: taskId, title: title.trim() || new URL(full).hostname, url: full });
    if (error) setError(error.message); else { setTitle(""); setUrl(""); load(); }
  }
  async function remove(l: CardLink) {
    if (!confirm(`Remove the link "${l.title}"?`)) return;
    const { error } = await supabase.from("card_links").delete().eq("id", l.id);
    if (error) setError(error.message); else load();
  }
  return (
    <section className="mt-6 text-sm" aria-label="Links"><h3 className="mb-2 font-semibold">Links</h3>
      {links.map((l) => <div key={l.id} className="flex items-center gap-2 py-1"><a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url} className="min-w-0 flex-1 truncate font-semibold underline decoration-brand decoration-2">{l.title}</a>
        {mayEdit && <button className="px-2 text-neutral-500 hover:text-red-600" aria-label={`Remove link ${l.title}`} onClick={() => remove(l)}>Remove</button>}</div>)}
      {mayEdit ? <form onSubmit={add} className="mt-1 flex flex-wrap gap-2 sm:flex-nowrap">
        <input className="input sm:!w-48" aria-label="Link name" placeholder="Name, e.g. Content strategy" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="input" aria-label="Link address" placeholder="Paste the link" required maxLength={1900} value={url} onChange={(e) => setUrl(e.target.value)} /><button className="btn shrink-0">Add link</button></form>
        : !links.length && <p className="label">No links.</p>}
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </section>
  );
}

export function FilesAndComments({ task, people }: { task: Task; people: Profile[] }) {
  const me = useMe(), canWrite = me.role !== "viewer", taskId = task.id, box = useRef<HTMLTextAreaElement>(null);
  const [comments, setComments] = useState<Comment[]>([]), [files, setFiles] = useState<string[]>([]), [team, setTeam] = useState<string[]>([]);
  const [body, setBody] = useState(""), [typing, setTyping] = useState<{ at: number; text: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = useCallback(async () => {
    const [c, f, m] = await Promise.all([supabase.from("task_comments").select("*").eq("task_id", taskId).order("created_at"),
      supabase.storage.from("task-files").list(taskId), supabase.from("client_members").select("user_id").eq("client_id", task.client_id)]);
    setComments((c.data as Comment[]) ?? []); setFiles((f.data ?? []).map((x) => x.name)); setTeam((m.data ?? []).map((x) => x.user_id));
  }, [taskId, task.client_id]);
  useEffect(() => { load(); }, [load]);

  // Only people who can open this card, managers first.
  const taggable = people.filter((p) => p.active && p.id !== me.id && (isManager(p) || team.includes(p.id) || p.id === task.assignee_id)).sort((a, b) => Number(isManager(b)) - Number(isManager(a)));
  const matches = typing ? taggable.filter((p) => p.full_name.toLowerCase().includes(typing.text.toLowerCase())).slice(0, 8) : [];
  function change(text: string, cursor: number) {
    setBody(text);
    const m = /(^|\s)@([^@\n]*)$/.exec(text.slice(0, cursor));
    setTyping(m ? { at: cursor - m[2].length - 1, text: m[2] } : null);
  }
  function choose(p: Profile) {
    const before = body.slice(0, typing!.at) + `@${p.full_name} `, next = before + body.slice(typing!.at + 1 + typing!.text.length);
    setBody(next); setTyping(null);
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(before.length, before.length); });
  }
  function startTag() {
    const next = body && !/\s$/.test(body) ? body + " @" : body + "@";
    change(next, next.length);
    requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(next.length, next.length); });
  }
  async function comment(e: FormEvent) {
    e.preventDefault(); setError("");
    if (!body.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body: body.trim(), tagged: findTagged(body, taggable) });
    setBusy(false);
    if (error) setError(error.message); else { setBody(""); setTyping(null); load(); }
  }
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const { error } = await supabase.storage.from("task-files").upload(`${taskId}/${file.name.replace(/[^\w.\- ]/g, "_")}`, file);
    input.value = "";
    if (error) setError(error.message); else load();
  }
  async function download(name: string) {
    const { data, error } = await supabase.storage.from("task-files").createSignedUrl(`${taskId}/${name}`, 60, { download: true });
    if (error) setError(error.message); else window.location.assign(data.signedUrl);
  }
  const name = (id: string) => people.find((p) => p.id === id)?.full_name ?? "Former member";
  const tagged = findTagged(body, taggable);
  return (
    <div className="mt-6 space-y-3 text-sm">
      <h3 className="font-semibold">Attachments</h3>
      {files.map((f) => <button key={f} className="btn mr-2" onClick={() => download(f)}>{f}</button>)}
      {canWrite && <input type="file" aria-label="Upload a file" onChange={(e) => upload(e.target)} />}
      <h3 className="font-semibold">Comments</h3>
      {comments.map((c) => <div key={c.id} className="break-words"><b>{name(c.author_id)}</b> <span className="text-xs text-neutral-500">{new Date(c.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
        <p className="whitespace-pre-wrap">{c.body}</p>{c.tagged.length > 0 && <p className="mt-0.5 flex flex-wrap gap-1">{c.tagged.map((id) => <span key={id} className="rounded bg-brand px-1.5 py-0.5 text-xs font-semibold text-black">@{name(id)}</span>)}</p>}</div>)}
      {canWrite && <form onSubmit={comment} className="space-y-2">
        <textarea ref={box} className="input" rows={2} required value={body} aria-label="Add a comment" placeholder="Write a comment. Type @ to tag someone." onChange={(e) => change(e.target.value, e.target.selectionStart)}
          onKeyDown={(e) => { if (!typing || !matches.length) return; if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(matches[0]); } }} />
        {typing && (matches.length > 0 || !typing.text.includes(" ")) && <div role="group" aria-label="People you can tag" className="rounded-lg border border-neutral-300 p-1 dark:border-neutral-700">
          {matches.map((p) => <button type="button" key={p.id} className="block w-full rounded px-2 py-1.5 text-left hover:bg-neutral-200 dark:hover:bg-neutral-800" onClick={() => choose(p)}><b>{p.full_name}</b> <span className="text-xs text-neutral-500">{ROLES[p.role]}</span></button>)}
          {!matches.length && <p className="label px-2 py-1">Nobody with access to this card matches.</p>}</div>}
        {tagged.length > 0 && <p className="text-xs">Will notify {tagged.map(name).join(", ")}</p>}
        <div className="flex gap-2"><button className="btn-primary" disabled={busy}>{busy ? "Posting" : "Post"}</button><button type="button" className="btn" onClick={startTag}>@ Tag someone</button></div></form>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
    </div>
  );
}
