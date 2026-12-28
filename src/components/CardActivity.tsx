"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ChecklistItem, isManager, Profile, ROLES, Task } from "@/lib/types";
import { useMe } from "./Shell";

type CardLink = { id: string; title: string; url: string };
type Comment = { id: string; author_id: string; body: string; tagged: string[]; created_at: string };
type Event = { id: number; actor_id: string | null; detail: string; created_at: string };
const when = (d: string) => new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export const Avatar = ({ name }: { name: string }) => <span title={name} aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-black text-[11px] font-bold text-brand dark:bg-neutral-700">{name.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>;

/** Plain text with web addresses made clickable. */
export const Linked = ({ text }: { text: string }) => <>{text.split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)])/i).map((part, i) => i % 2
  ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline decoration-brand decoration-2">{part}</a> : part)}</>;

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

export function Links({ taskId, mayEdit, show }: { taskId: string; mayEdit: boolean; show: boolean }) {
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
  if (!links.length && !show && !error) return null;
  return (
    <section aria-label="Links"><h3 className="mb-2 font-bold">Links</h3>
      {links.map((l) => <div key={l.id} className="flex items-center gap-2 py-1"><a href={l.url} target="_blank" rel="noopener noreferrer" title={l.url} className="min-w-0 flex-1 truncate font-semibold underline decoration-brand decoration-2">{l.title}</a>
        {mayEdit && <button className="px-2 text-neutral-500 hover:text-red-600" aria-label={`Remove link ${l.title}`} onClick={() => remove(l)}>Remove</button>}</div>)}
      {mayEdit && show && <form onSubmit={add} className="mt-1 flex flex-wrap gap-2 sm:flex-nowrap">
        <input autoFocus className="input sm:!w-48" aria-label="Link name" placeholder="Name, e.g. Content strategy" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input className="input" aria-label="Link address" placeholder="Paste the link" required maxLength={1900} value={url} onChange={(e) => setUrl(e.target.value)} /><button className="btn shrink-0">Add link</button></form>}
      {!links.length && !mayEdit && <p className="label">No links.</p>}
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </section>
  );
}

export function Checklist({ taskId, mayEdit, show, onChange }: { taskId: string; mayEdit: boolean; show: boolean; onChange: () => void }) {
  const [items, setItems] = useState<ChecklistItem[]>([]), [body, setBody] = useState(""), [error, setError] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("checklist_items").select("*").eq("task_id", taskId).order("created_at");
    setItems((data as ChecklistItem[]) ?? []);
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await q;
    setError(error?.message ?? ""); await load(); onChange();
  }
  const done = items.filter((i) => i.done).length;
  if (!items.length && !show) return null;
  return (
    <section aria-label="Checklist"><h3 className="mb-2 flex justify-between font-bold">Checklist{items.length > 0 && <span className="font-normal">{done} of {items.length}</span>}</h3>
      {items.length > 0 && <div className="mb-2 h-2 rounded bg-neutral-200 dark:bg-neutral-800"><div className="h-2 rounded bg-brand" style={{ width: `${(100 * done) / items.length}%` }} /></div>}
      {items.map((i) => <div key={i.id} className="flex items-center gap-2 py-1"><label className="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" checked={i.done} disabled={!mayEdit}
        onChange={() => run(supabase.from("checklist_items").update({ done: !i.done }).eq("id", i.id))} /><span className={`min-w-0 break-words ${i.done ? "text-neutral-500 line-through" : ""}`}>{i.body}</span></label>
        {mayEdit && <button className="px-2 text-neutral-500 hover:text-red-600" aria-label={`Remove ${i.body}`} onClick={() => run(supabase.from("checklist_items").delete().eq("id", i.id))}>Remove</button>}</div>)}
      {mayEdit ? <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) { run(supabase.from("checklist_items").insert({ task_id: taskId, body: body.trim() })); setBody(""); } }}>
        <input className="input" aria-label="New checklist item" placeholder="Add a checklist item" maxLength={300} value={body} onChange={(e) => setBody(e.target.value)} /><button className="btn">Add</button></form>
        : !items.length && <p className="label">No checklist.</p>}
      {error && <p role="alert" className="mt-1 text-red-600">{error}</p>}
    </section>
  );
}

/** Comments with @tags, mixed with what happened to the card, newest first. */
export function Comments({ task, people, team }: { task: Task; people: Profile[]; team: string[] }) {
  const me = useMe(), canWrite = me.role !== "viewer", taskId = task.id, box = useRef<HTMLTextAreaElement>(null);
  const [comments, setComments] = useState<Comment[]>([]), [events, setEvents] = useState<Event[]>([]), [details, setDetails] = useState(true);
  const [body, setBody] = useState(""), [typing, setTyping] = useState<{ at: number; text: string } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const load = useCallback(async () => {
    const [c, a] = await Promise.all([supabase.from("task_comments").select("*").eq("task_id", taskId).order("created_at"), supabase.from("activity").select("*").eq("task_id", taskId).order("created_at")]);
    if (c.error || a.error) setError((c.error ?? a.error)!.message);
    setComments((c.data as Comment[]) ?? []); setEvents((a.data as Event[]) ?? []);
  }, [taskId]);
  useEffect(() => { load(); }, [load, task.list_id]);

  // Only people who can open this card, managers first.
  const taggable = people.filter((p) => p.active && p.id !== me.id && (isManager(p) || team.includes(p.id) || p.id === task.assignee_id)).sort((a, b) => Number(isManager(b)) - Number(isManager(a)));
  const matches = typing ? taggable.filter((p) => p.full_name.toLowerCase().includes(typing.text.toLowerCase())).slice(0, 8) : [];
  function change(text: string, cursor: number) {
    setBody(text);
    const m = /(^|\s)@([^@\n]*)$/.exec(text.slice(0, cursor));
    setTyping(m ? { at: cursor - m[2].length - 1, text: m[2] } : null);
  }
  const focusAt = (n: number) => requestAnimationFrame(() => { box.current?.focus(); box.current?.setSelectionRange(n, n); });
  function choose(p: Profile) {
    const before = body.slice(0, typing!.at) + `@${p.full_name} `;
    setBody(before + body.slice(typing!.at + 1 + typing!.text.length)); setTyping(null); focusAt(before.length);
  }
  function startTag() {
    const next = body && !/\s$/.test(body) ? body + " @" : body + "@";
    change(next, next.length); focusAt(next.length);
  }
  async function comment(e: FormEvent) {
    e.preventDefault(); setError("");
    if (!body.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body: body.trim(), tagged: findTagged(body, taggable) });
    setBusy(false);
    if (error) setError(error.message); else { setBody(""); setTyping(null); load(); }
  }
  const name = (id: string | null) => people.find((p) => p.id === id)?.full_name ?? "Former member", tagged = findTagged(body, taggable);
  const feed = [...comments.map((c) => ({ at: c.created_at, c, e: null })), ...(details ? events.map((e) => ({ at: e.created_at, c: null, e })) : [])].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <section aria-label="Comments and activity" className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h3 className="font-bold">Comments and activity</h3><button className="btn !py-1" aria-pressed={details} onClick={() => setDetails(!details)}>{details ? "Hide details" : "Show details"}</button></div>
      {canWrite && <form onSubmit={comment} className="space-y-2">
        <textarea ref={box} className="input" rows={2} required value={body} aria-label="Add a comment" placeholder="Write a comment. Type @ to tag someone." onChange={(e) => change(e.target.value, e.target.selectionStart)}
          onKeyDown={(e) => { if (!typing || !matches.length) return; if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); choose(matches[0]); } }} />
        {typing && (matches.length > 0 || !typing.text.includes(" ")) && <div role="group" aria-label="People you can tag" className="rounded-lg border border-neutral-300 bg-white p-1 dark:border-neutral-700 dark:bg-neutral-900">
          {matches.map((p) => <button type="button" key={p.id} className="block w-full rounded px-2 py-1.5 text-left hover:bg-neutral-200 dark:hover:bg-neutral-800" onClick={() => choose(p)}><b>{p.full_name}</b> <span className="text-xs text-neutral-500">{ROLES[p.role]}</span></button>)}
          {!matches.length && <p className="label px-2 py-1">Nobody with access to this card matches.</p>}</div>}
        {tagged.length > 0 && <p className="text-xs">Will notify {tagged.map(name).join(", ")}</p>}
        <div className="flex gap-2"><button className="btn-primary" disabled={busy}>{busy ? "Posting" : "Post"}</button><button type="button" className="btn" onClick={startTag}>@ Tag someone</button></div></form>}
      {error && <p role="alert" className="text-red-600">{error}</p>}
      {feed.map(({ at, c, e }) => { const who = c ? name(c.author_id) : e!.actor_id ? name(e!.actor_id) : "Social Desk"; return (
        <div key={c ? c.id : "e" + e!.id} className="flex gap-2"><Avatar name={who} /><div className="min-w-0 flex-1 break-words"><b>{who}</b>{e && ` ${e.detail}`}<span className="block text-xs text-neutral-500">{when(at)}</span>
          {c && <div className="mt-1 rounded-lg border border-neutral-200 bg-white p-2 dark:border-neutral-700 dark:bg-neutral-900"><p className="whitespace-pre-wrap"><Linked text={c.body} /></p>
            {c.tagged.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{c.tagged.map((id) => <span key={id} className="rounded bg-brand px-1.5 py-0.5 text-xs font-semibold text-black">@{name(id)}</span>)}</p>}</div>}</div></div>); })}
      {!events.length && <p className="label">Card created {when(task.created_at)}</p>}
    </section>
  );
}
