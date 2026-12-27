"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Client, isManager, PRIORITIES, Profile, STATUSES, Task } from "@/lib/types";
import { useMe } from "./Shell";
import { Field, Modal } from "./ui";

export default function TaskForm({ task, clientId, clients, people, onClose, onSaved }:
  { task?: Task; clientId?: string; clients: Client[]; people: Profile[]; onClose: () => void; onSaved: () => void }) {
  const me = useMe(), manager = isManager(me), mayStatus = manager || (task?.assignee_id === me.id && me.role !== "viewer");
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const f = new FormData(e.currentTarget);
    const row: any = manager ? { { title: String(f.get("title")).trim(), client_id: f.get("client_id"), description: f.get("description") || null,
      assignee_id: f.get("assignee_id") || null, priority: f.get("priority"), status: f.get("status"),
      start_date: f.get("start_date") || null, deadline: f.get("deadline") || null } : { status: f.get("status") };
    const { error } = task ? await supabase.from("tasks").update(row).eq("id", task.id).select("id").single() : await supabase.from("tasks").insert(row);
    if (error) { setError(error.message); setBusy(false); return; }
    onSaved(); onClose();
  }
  async function remove() {
    if (!confirm("Delete this task?")) return;
    const { error } = await supabase.from("tasks").delete().eq("id", task!.id);
    if (error) setError(error.message); else { onSaved(); onClose(); }
  }
  return (
    <Modal title={task ? "Task" : "New task"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Task name *" wide><input className="input" name="title" required disabled={!manager} defaultValue={task?.title} /></Field>
        <Field label="Client *"><select className="input" name="client_id" required disabled={!manager} defaultValue={task?.client_id ?? clientId ?? ""}>
          <option value="">Choose…</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Assigned to"><select className="input" name="assignee_id" disabled={!manager} defaultValue={task?.assignee_id ?? ""}>
          <option value="">Unassigned</option>{people.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></Field>
        <Field label="Priority"><select className="input" name="priority" disabled={!manager} defaultValue={task?.priority ?? "medium"}>{PRIORITIES.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Status"><select className="input" name="status" disabled={!mayStatus} defaultValue={task?.status ?? "todo"}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Start date"><input className="input" type="date" name="start_date" disabled={!manager} defaultValue={task?.start_date ?? ""} /></Field>
        <Field label="Deadline"><input className="input" type="date" name="deadline" disabled={!manager} defaultValue={task?.deadline ?? ""} /></Field>
        <Field label="Description" wide><textarea className="input" name="description" rows={3} disabled={!manager} defaultValue={task?.description ?? ""} /></Field>
        {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        {mayStatus && <button className="btn-primary" disabled={busy}>Save task</button>}
        {task && manager && <button type="button" className="btn text-red-600" onClick={remove}>Delete task</button>}
      </form>
      {task && <Extras taskId={task.id} people={people} />}
    </Modal>
  );
}

function Extras({ taskId, people }: { taskId: string; people: Profile[] }) {
  const me = useMe(), canWrite = me.role !== "viewer";
  const [comments, setComments] = useState<{ id: string; author_id: string; body: string }[]>([]);
  const [files, setFiles] = useState<string[]>([]), [body, setBody] = useState("");
  const load = useCallback(async () => {
    const [c, f] = await Promise.all([supabase.from("task_comments").select("*").eq("task_id", taskId).order("created_at"), supabase.storage.from("task-files").list(taskId)]);
    setComments(c.data ?? []); setFiles((f.data ?? []).map((x) => x.name));
  }, [taskId]);
  useEffect(() => { load(); }, [load]);
  async function upload(file?: File) {
    if (!file) return;
    const safe = file.name.replace(/[^\w.\- ]/g, "_");
    const { error } = await supabase.storage.from("task-files").upload(`${taskId}/${safe}`, file);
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
    <div className="mt-5 space-y-3 text-sm">
      <h3 className="font-semibold">Attachments</h3>
      {files.map((f) => <button key={f} className="btn mr-2" onClick={() => download(f)}>{f}</button>)}
      {canWrite && <input type="file" onChange={(e) => upload(e.target.files?.[0])} />}
      <h3 className="font-semibold">Comments</h3>
      {comments.map((c) => <p key={c.id}><b>{people.find((p) => p.id === c.author_id)?.full_name}:</b> {c.body}</p>)}
      {canWrite && <form onSubmit={comment} className="flex gap-2"><input className="input" required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a comment" /><button className="btn">Post</button></form>}
    </div>
  );
}
