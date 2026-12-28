"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { BoardList, ChecklistItem, Client, isAdmin, isManager, LABELS, PRIORITIES, Profile, Task } from "@/lib/types";
import { useMe } from "./Shell";
import { Field, Modal } from "./ui";

export default function TaskForm({ task, clientId, listId, clients, people, lists, onClose, onSaved }:
  { task?: Task; clientId?: string; listId?: string; clients: Client[]; people: Profile[]; lists: BoardList[]; onClose: () => void; onSaved: () => void }) {
  const me = useMe(), manager = isManager(me), mayMove = manager || (task?.assignee_id === me.id && me.role !== "viewer");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [client, setClient] = useState(task?.client_id ?? clientId ?? ""), [labels, setLabels] = useState<string[]>(task?.labels ?? []);
  const board = lists.filter((l) => l.client_id === client);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget), start = f.get("start_date") || null, deadline = f.get("deadline") || null;
    if (start && deadline && deadline < start) { setError("The deadline cannot be before the start date."); return; }
    setBusy(true);
    const row: any = manager ? { title: String(f.get("title")).trim(), client_id: client, list_id: f.get("list_id"), description: f.get("description") || null,
      ...(isAdmin(me) ? { assignee_id: f.get("assignee_id") || null } : {}), priority: f.get("priority"), labels, start_date: start, deadline } : { list_id: f.get("list_id") };
    const { error } = task ? await supabase.from("tasks").update(row).eq("id", task.id).select("id").single() : await supabase.from("tasks").insert(row);
    if (error) { setError(error.message); setBusy(false); return; }
    onSaved(); onClose();
  }
  async function remove() {
    if (!confirm("Permanently delete this card with its checklist, comments and files?")) return;
    const { data: files } = await supabase.storage.from("task-files").list(task!.id);
    const { error } = await supabase.from("tasks").delete().eq("id", task!.id);
    if (error) { setError(error.message); return; }
    if (files?.length) await supabase.storage.from("task-files").remove(files.map((x) => `${task!.id}/${x.name}`));
    onSaved(); onClose();
  }
  return (
    <Modal title={task ? task.title : "New card"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Card name" wide><input className="input" name="title" required maxLength={200} disabled={!manager} defaultValue={task?.title} /></Field>
        <fieldset disabled={!manager} className="sm:col-span-2"><legend className="label">Labels</legend><div className="flex flex-wrap gap-1.5">
          {Object.entries(LABELS).filter(([l]) => manager || labels.includes(l)).map(([l, color]) => <button type="button" key={l} aria-pressed={labels.includes(l)}
            onClick={() => setLabels(labels.includes(l) ? labels.filter((x) => x !== l) : [...labels, l])}
            className={`rounded px-2.5 py-1 text-xs font-semibold ${labels.includes(l) ? color : "border border-neutral-300 dark:border-neutral-700"}`}>{l}</button>)}
          {!manager && !labels.length && <span className="text-sm">None</span>}</div></fieldset>
        <Field label="Client board"><select className="input" required disabled={!manager} value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">Choose a client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="List"><select key={client} className="input" name="list_id" required disabled={!mayMove} defaultValue={(client === task?.client_id ? task?.list_id : listId) ?? board[0]?.id}>
          {board.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
        <Field label={isAdmin(me) ? "Assigned to" : "Assigned to (set by an administrator)"}><select className="input" name="assignee_id" disabled={!isAdmin(me)} defaultValue={task?.assignee_id ?? ""}>
          <option value="">Unassigned</option>{people.filter((p) => (p.active && p.role !== "viewer") || p.id === task?.assignee_id).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></Field>
        <Field label="Priority"><select className="input capitalize" name="priority" disabled={!manager} defaultValue={task?.priority ?? "medium"}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Start date"><input className="input" type="date" name="start_date" disabled={!manager} defaultValue={task?.start_date ?? ""} /></Field>
        <Field label="Deadline"><input className="input" type="date" name="deadline" disabled={!manager} defaultValue={task?.deadline ?? ""} /></Field>
        <Field label="Description" wide><textarea className="input" name="description" rows={3} disabled={!manager} defaultValue={task?.description ?? ""} /></Field>
        {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <div className="flex gap-2 sm:col-span-2">{mayMove && <button className="btn-primary" disabled={busy}>{task ? "Save card" : "Add card"}</button>}
          {task && manager && <button type="button" className="btn text-red-600" onClick={remove}>Delete card</button>}</div>
      </form>
      {task && <><Checklist taskId={task.id} mayEdit={mayMove} onChange={onSaved} /><Extras taskId={task.id} people={people} /></>}
    </Modal>
  );
}

function Checklist({ taskId, mayEdit, onChange }: { taskId: string; mayEdit: boolean; onChange: () => void }) {
  const [items, setItems] = useState<ChecklistItem[]>([]), [body, setBody] = useState("");
  const load = useCallback(async () => {
    const { data } = await supabase.from("checklist_items").select("*").eq("task_id", taskId).order("created_at");
    setItems((data as ChecklistItem[]) ?? []);
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  async function run(q: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await q;
    if (error) alert(error.message);
    await load(); onChange();
  }
  const done = items.filter((i) => i.done).length;
  return (
    <section className="mt-6 text-sm">
      <h3 className="mb-2 flex justify-between font-semibold">Checklist{items.length > 0 && <span className="font-normal">{done} of {items.length}</span>}</h3>
      {items.length > 0 && <div className="mb-2 h-2 rounded bg-neutral-200 dark:bg-neutral-800"><div className="h-2 rounded bg-brand" style={{ width: `${(100 * done) / items.length}%` }} /></div>}
      {items.map((i) => <div key={i.id} className="flex items-center gap-2 py-1"><label className="flex min-w-0 flex-1 items-center gap-2"><input type="checkbox" checked={i.done} disabled={!mayEdit}
        onChange={() => run(supabase.from("checklist_items").update({ done: !i.done }).eq("id", i.id))} /><span className={`break-words ${i.done ? "text-neutral-500 line-through" : ""}`}>{i.body}</span></label>
        {mayEdit && <button className="px-2 text-neutral-500 hover:text-red-600" aria-label={`Remove ${i.body}`} onClick={() => run(supabase.from("checklist_items").delete().eq("id", i.id))}>Remove</button>}</div>)}
      {mayEdit ? <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) { run(supabase.from("checklist_items").insert({ task_id: taskId, body: body.trim() })); setBody(""); } }}>
        <input className="input" aria-label="New checklist item" placeholder="Add a checklist item" maxLength={300} value={body} onChange={(e) => setBody(e.target.value)} /><button className="btn">Add</button></form>
        : !items.length && <p className="label">No checklist.</p>}
    </section>
  );
}

function Extras({ taskId, people }: { taskId: string; people: Profile[] }) {
  const me = useMe(), canWrite = me.role !== "viewer";
  const [comments, setComments] = useState<{ id: string; author_id: string; body: string; created_at: string }[]>([]);
  const [files, setFiles] = useState<string[]>([]), [body, setBody] = useState("");
  const load = useCallback(async () => {
    const [c, f] = await Promise.all([supabase.from("task_comments").select("*").eq("task_id", taskId).order("created_at"), supabase.storage.from("task-files").list(taskId)]);
    setComments(c.data ?? []); setFiles((f.data ?? []).map((x) => x.name));
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  async function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    const safe = file.name.replace(/[^\w.\- ]/g, "_");
    const { error } = await supabase.storage.from("task-files").upload(`${taskId}/${safe}`, file);
    input.value = "";
    if (error) alert(error.message); else load();
  }
  async function download(name: string) {
    const { data, error } = await supabase.storage.from("task-files").createSignedUrl(`${taskId}/${name}`, 60, { download: true });
    if (error) alert(error.message); else window.location.assign(data.signedUrl);
  }
  async function comment(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.from("task_comments").insert({ task_id: taskId, body });
    if (error) alert(error.message); else { setBody(""); load(); }
  }
  return (
    <div className="mt-6 space-y-3 text-sm">
      <h3 className="font-semibold">Attachments</h3>
      {files.map((f) => <button key={f} className="btn mr-2" onClick={() => download(f)}>{f}</button>)}
      {canWrite && <input type="file" aria-label="Upload a file" onChange={(e) => upload(e.target)} />}
      <h3 className="font-semibold">Comments</h3>
      {comments.map((c) => <p key={c.id} className="break-words"><b>{people.find((p) => p.id === c.author_id)?.full_name ?? "Former member"}</b> <span className="text-xs text-neutral-500">{new Date(c.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span><br />{c.body}</p>)}
      {canWrite && <form onSubmit={comment} className="flex gap-2"><input className="input" required value={body} onChange={(e) => setBody(e.target.value)} aria-label="Add a comment" placeholder="Add a comment" /><button className="btn">Post</button></form>}
    </div>
  );
}
