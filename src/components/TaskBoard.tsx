"use client";
import { useEffect, useState } from "react";
import type { useData } from "@/lib/data";
import { useCovers } from "@/lib/files";
import { supabase } from "@/lib/supabase";
import { BoardList, canMove, fmtDate, isManager, isOverdue, LABELS, PRIORITIES, PRIORITY_STYLE, Status, STATUSES, Task } from "@/lib/types";
import { useMe } from "./Shell";
import TaskForm from "./TaskForm";

type Column = { key: string; name: string; status: Status; list?: BoardList };
const plain = (name?: string) => (name ?? "").trim().toLowerCase();
const NONE = { q: "", client: "", who: "", label: "", priority: "", due: "" };

export default function TaskBoard({ data, clientId, openCard, onCardOpened }:
  { data: ReturnType<typeof useData>; clientId?: string; openCard?: string | null; onCardOpened?: () => void }) {
  const me = useMe(), { clients, people, lists, checks, reload } = data, manager = isManager(me);
  const [scope, setScope] = useState("all"), [view, setView] = useState("Board"), [f, setF] = useState(NONE);
  const [open, setOpen] = useState<Task | { listId?: string } | null>(null), [month, setMonth] = useState(() => new Date());
  const [moved, setMoved] = useState<Record<string, Partial<Task>>>({}), [over, setOver] = useState(""), [error, setError] = useState("");
  useEffect(() => setMoved({}), [data.tasks]); // fresh data replaces the instant preview of a move
  useEffect(() => {
    const t = openCard && data.tasks.find((x) => x.id === openCard);
    if (t) { setOpen(t); onCardOpened?.(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCard, data.tasks]);

  const tasks = data.tasks.map((t) => (moved[t.id] ? { ...t, ...moved[t.id] } : t)).sort((a, b) => a.position - b.position);
  const shown = tasks.filter((t) => (!clientId || t.client_id === clientId) && (scope === "all" || (scope === "mine" ? t.assignee_id === me.id : t.assignee_id !== me.id && !!t.assignee_id))
    && (!f.client || t.client_id === f.client) && (!f.who || (f.who === "none" ? !t.assignee_id : t.assignee_id === f.who)) && (!f.label || t.labels.includes(f.label)) && (!f.priority || t.priority === f.priority)
    && (!f.due || (f.due === "overdue" ? isOverdue(t) : !t.deadline)) && t.title.toLowerCase().includes(f.q.toLowerCase()));
  const columns: Column[] = clientId ? lists.filter((l) => l.client_id === clientId).map((l) => ({ key: l.id, name: l.name, status: l.status, list: l }))
    : [...lists].sort((a, b) => a.position - b.position).filter((l) => !f.client || l.client_id === f.client)
      .filter((l, i, all) => all.findIndex((x) => plain(x.name) === plain(l.name)) === i).map((l) => ({ key: plain(l.name), name: l.name, status: l.status })); // all clients: same-named lists share a column
  const coverOf = useCovers(shown);
  const inColumn = (t: Task, c: Column) => (c.list ? t.list_id === c.key : plain(lists.find((l) => l.id === t.list_id)?.name) === c.key);
  const mayMove = (t: Task) => canMove(me, t);
  const person = (id: string | null) => people.find((p) => p.id === id)?.full_name;

  async function drop(id: string, c: Column, before?: Task) {
    setOver("");
    const t = tasks.find((x) => x.id === id);
    if (!t || !mayMove(t) || before?.id === id) return;
    const target = c.list ?? lists.find((l) => l.client_id === t.client_id && plain(l.name) === c.key);
    if (!target) { setError(`This client's board has no list called "${c.name}".`); return; }
    const column = tasks.filter((x) => inColumn(x, c) && x.id !== id), at = before ? column.findIndex((x) => x.id === before.id) : column.length;
    const prev = column[at - 1]?.position, next = column[at]?.position;
    const position = prev !== undefined && next !== undefined ? (prev + next) / 2 : prev !== undefined ? prev + 1 : next !== undefined ? next - 1 : t.position;
    const change: Partial<Task> = inColumn(t, c) ? { position } : { position, list_id: target.id };
    setError(""); setMoved((m) => ({ ...m, [id]: { ...change, status: target.status } }));
    const { error } = await supabase.from("tasks").update(change).eq("id", id).select("id").single();
    if (error) { setError(error.message); setMoved({}); } else await reload();
  }
  async function quickAdd(c: Column, title: string) {
    const { error } = await supabase.from("tasks").insert({ client_id: clientId, list_id: c.key, title });
    setError(error?.message ?? ""); await reload();
  }
  const card = (t: Task, c?: Column) => {
    const items = checks.filter((x) => x.task_id === t.id), done = items.filter((x) => x.done).length, who = person(t.assignee_id), cover = coverOf(t);
    return <button key={t.id} draggable={!!c && mayMove(t)} onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)} onClick={() => setOpen(t)}
      onDragOver={(e) => { if (c) { e.preventDefault(); e.stopPropagation(); setOver(t.id); } }} onDrop={(e) => { if (c) { e.preventDefault(); e.stopPropagation(); drop(e.dataTransfer.getData("text/plain"), c, t); } }}
      className={`block w-full rounded-lg border bg-white p-3 text-left text-sm shadow-sm hover:border-neutral-500 dark:bg-neutral-900 ${over === t.id ? "border-t-4 border-t-brand" : "border-neutral-200 dark:border-neutral-700"}`}>
      {cover && <img src={cover} alt="" loading="lazy" draggable={false} className="mb-2 max-h-48 w-full rounded bg-neutral-950 object-contain" />}
      {t.labels.length > 0 && <span className="mb-1.5 flex flex-wrap gap-1">{t.labels.map((l) => <span key={l} className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${LABELS[l] ?? "bg-neutral-300 text-black"}`}>{l}</span>)}</span>}
      <span className="block font-medium break-words">{t.title}</span>
      {!clientId && plain(clients.find((x) => x.id === t.client_id)?.name) !== plain(t.title) && <span className="block text-xs text-neutral-500">{clients.find((x) => x.id === t.client_id)?.name}</span>}
      <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
        {t.priority !== "medium" && <span className={`rounded px-1.5 py-0.5 font-semibold capitalize ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span>}
        {t.deadline && <span className={`rounded px-1.5 py-0.5 ${isOverdue(t) ? "bg-red-700 text-white" : t.status === "completed" ? "bg-green-700 text-white" : "bg-neutral-100 dark:bg-neutral-800"}`}>{isOverdue(t) ? "Overdue " : ""}{fmtDate(t.deadline)}</span>}
        {items.length > 0 && <span className={`rounded px-1.5 py-0.5 ${done === items.length ? "bg-green-700 text-white" : "bg-neutral-100 dark:bg-neutral-800"}`}>{done}/{items.length} done</span>}
        <span className="flex-1" />{who && <span title={who} aria-label={`Assigned to ${who}`} className="grid size-7 place-items-center rounded-full bg-black text-[11px] font-bold text-brand dark:bg-neutral-700">{who.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase()}</span>}
      </span></button>;
  };
  const pick = (k: keyof typeof NONE, label: string, options: [string, string][]) => <select className="input !w-auto" aria-label={label} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
    <option value="">{label}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>;
  const y = month.getFullYear(), m = month.getMonth(), lead = new Date(y, m, 1).getDay(), len = new Date(y, m + 1, 0).getDate();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {[["all", "All cards"], ["mine", "My cards"], ["team", "Team cards"]].map(([k, l]) => <button key={k} aria-pressed={scope === k} className={scope === k ? "btn-primary" : "btn"} onClick={() => setScope(k)}>{l}</button>)}
        <span className="flex-1" />
        {["Board", "List", "Calendar"].map((v) => <button key={v} aria-pressed={view === v} className={view === v ? "btn-primary" : "btn"} onClick={() => setView(v)}>{v}</button>)}
        {manager && clients.length > 0 && <button className="btn-primary" onClick={() => setOpen({})}>New card</button>}
      </div>
      <div className="flex flex-wrap gap-2"><input className="input !w-44" aria-label="Search cards" placeholder="Search cards" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        {!clientId && pick("client", "All clients", clients.map((c) => [c.id, c.name]))}{pick("who", "Everyone", [["none", "Unassigned"], ...people.filter((p) => p.role !== "viewer").map((p) => [p.id, p.full_name] as [string, string])])}
        {pick("label", "All labels", Object.keys(LABELS).map((l) => [l, l]))}{pick("priority", "All priorities", PRIORITIES.map((p) => [p, p[0].toUpperCase() + p.slice(1)]))}{pick("due", "Any deadline", [["overdue", "Overdue"], ["none", "No deadline"]])}
        {Object.values(f).some(Boolean) && <button className="btn" onClick={() => setF(NONE)}>Clear</button>}</div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {view === "Board" && <div className="flex items-start gap-3 overflow-x-auto pb-4">{columns.map((c, i) => { const cards = shown.filter((t) => inColumn(t, c)); return (
        <section key={c.key} aria-label={c.name} onDragOver={(e) => { e.preventDefault(); setOver(c.key); }} onDragLeave={() => setOver("")} onDrop={(e) => { e.preventDefault(); drop(e.dataTransfer.getData("text/plain"), c); }}
          className={`w-72 shrink-0 rounded-xl bg-neutral-200/70 p-2 dark:bg-neutral-800/60 ${over === c.key ? "outline-2 outline-brand" : ""}`}>
          <ColumnHead column={c} count={cards.length} left={columns[i - 1]?.list} right={columns[i + 1]?.list} edit={manager && !!c.list} empty={!data.tasks.some((t) => t.list_id === c.key)} onDone={(msg) => { setError(msg); reload(); }} />
          <div className="max-h-[65vh] min-h-10 space-y-2 overflow-y-auto">{cards.map((t) => card(t, c))}</div>
          {manager && c.list && <QuickAdd label="Add a card" onAdd={(title) => quickAdd(c, title)} />}</section>); })}
        {manager && clientId && <NewList clientId={clientId} onDone={(msg) => { setError(msg); reload(); }} />}</div>}
      {view === "List" && <div className="card overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="text-neutral-500"><th className="py-2 pr-4">Card</th><th className="pr-4">Client</th><th className="pr-4">List</th><th className="pr-4">Assigned to</th><th className="pr-4">Priority</th><th>Deadline</th></tr></thead>
        <tbody>{shown.map((t) => <tr key={t.id} className="border-t border-neutral-200 dark:border-neutral-800"><td className="py-2 pr-4"><button className="text-left font-semibold underline decoration-brand decoration-2" onClick={() => setOpen(t)}>{t.title}</button></td>
          <td className="pr-4">{clients.find((c) => c.id === t.client_id)?.name}</td><td className="pr-4">{lists.find((l) => l.id === t.list_id)?.name ?? STATUSES[t.status]}</td><td className="pr-4">{person(t.assignee_id) ?? "Unassigned"}</td>
          <td className="pr-4"><span className={`rounded px-1.5 py-0.5 text-xs font-semibold capitalize ${PRIORITY_STYLE[t.priority]}`}>{t.priority}</span></td><td className={`whitespace-nowrap ${isOverdue(t) ? "font-semibold text-red-600" : ""}`}>{t.deadline ? fmtDate(t.deadline) : "None"}{isOverdue(t) && ", overdue"}</td></tr>)}</tbody></table>{!shown.length && <p className="label">No cards here.</p>}</div>}
      {view === "Calendar" && <div>
        <div className="mb-2 flex items-center gap-2"><button className="btn" onClick={() => setMonth(new Date(y, m - 1, 1))}>Previous</button>
          <b>{month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</b><button className="btn" onClick={() => setMonth(new Date(y, m + 1, 1))}>Next</button></div>
        <div className="overflow-x-auto"><div className="grid min-w-[760px] grid-cols-7 gap-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="label">{d}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={"b" + i} />)}
          {Array.from({ length: len }, (_, i) => { const d = `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`; return (
            <div key={d} className="card min-h-24 min-w-0 !p-1 text-xs"><div>{i + 1}</div>{shown.filter((t) => t.deadline === d).map((t) =>
              <button key={t.id} title={t.title} onClick={() => setOpen(t)} className={`mt-1 block w-full truncate rounded px-1 py-0.5 text-left ${isOverdue(t) ? "bg-red-700 text-white" : t.status === "completed" ? "bg-green-700 text-white" : "bg-brand text-black"}`}>{t.title}</button>)}</div>); })}
        </div></div></div>}
      {open && <TaskForm task={"id" in open ? data.tasks.find((t) => t.id === open.id) ?? open : undefined} clientId={clientId} clients={clients} people={people} lists={lists} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function QuickAdd({ label, onAdd }: { label: string; onAdd: (title: string) => Promise<void> }) {
  const [on, setOn] = useState(false), [title, setTitle] = useState(""), [busy, setBusy] = useState(false);
  if (!on) return <button className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-sm text-neutral-600 hover:bg-neutral-300 dark:text-neutral-300 dark:hover:bg-neutral-700" onClick={() => setOn(true)}>+ {label}</button>;
  return <form className="mt-2 space-y-2" onSubmit={async (e) => { e.preventDefault(); if (!title.trim() || busy) return; setBusy(true); await onAdd(title.trim()); setTitle(""); setBusy(false); }}>
    <input autoFocus className="input" aria-label={label} placeholder="What needs doing?" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setOn(false)} />
    <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Add card</button><button type="button" className="btn" onClick={() => setOn(false)}>Cancel</button></div></form>;
}

function ColumnHead({ column, count, left, right, edit, empty, onDone }: { column: Column; count: number; left?: BoardList; right?: BoardList; edit: boolean; empty: boolean; onDone: (error: string) => void }) {
  const [on, setOn] = useState(false), [name, setName] = useState(column.name), table = () => supabase.from("lists");
  async function rename() {
    if (name.trim() && name.trim() !== column.name) { const { error } = await table().update({ name: name.trim() }).eq("id", column.key); onDone(error?.message ?? ""); }
    setOn(false);
  }
  async function swap(other: BoardList) {
    const a = await table().update({ position: other.position }).eq("id", column.key), b = await table().update({ position: column.list!.position }).eq("id", other.id);
    onDone((a.error ?? b.error)?.message ?? "");
  }
  async function remove() {
    if (!confirm(`Delete the list "${column.name}"?`)) return;
    const { error } = await table().delete().eq("id", column.key); onDone(error?.message ?? "");
  }
  return <div className="mb-2 px-1">
    <div className="flex items-center gap-2"><h3 className="min-w-0 flex-1 text-sm font-bold break-words">{column.name}</h3><span className="text-xs text-neutral-500">{count}</span>
      {edit && <button className="rounded px-1.5 text-xs text-neutral-600 hover:bg-neutral-300 dark:text-neutral-300 dark:hover:bg-neutral-700" aria-expanded={on} aria-label={`Edit list ${column.name}`} onClick={() => { setName(column.name); setOn(!on); }}>Edit</button>}</div>
    {on && <div className="mt-2 space-y-2"><form onSubmit={(e) => { e.preventDefault(); rename(); }} className="flex gap-1"><input className="input" aria-label="List name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn">Save</button></form>
      <p className="text-xs text-neutral-500">Counts as {STATUSES[column.status]}</p>
      <div className="flex flex-wrap gap-1 text-xs">{left && <button className="btn" onClick={() => swap(left)}>Move left</button>}{right && <button className="btn" onClick={() => swap(right)}>Move right</button>}{empty && <button className="btn text-red-600" onClick={remove}>Delete</button>}</div></div>}
  </div>;
}

function NewList({ clientId, onDone }: { clientId: string; onDone: (error: string) => void }) {
  const [on, setOn] = useState(false), [name, setName] = useState(""), [status, setStatus] = useState<Status>("in_progress");
  if (!on) return <button className="w-72 shrink-0 rounded-xl border-2 border-dashed border-neutral-300 p-3 text-left text-sm font-semibold dark:border-neutral-700" onClick={() => setOn(true)}>+ Add a list</button>;
  return <form className="w-72 shrink-0 space-y-2 rounded-xl bg-neutral-200/70 p-3 dark:bg-neutral-800/60" onSubmit={async (e) => {
    e.preventDefault(); if (!name.trim()) return;
    const { error } = await supabase.from("lists").insert({ client_id: clientId, name: name.trim(), status }); setName(""); setOn(false); onDone(error?.message ?? "");
  }}><input autoFocus className="input" aria-label="List name" placeholder="List name, e.g. Client Approval" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
    <label className="block"><span className="label">In reports, cards here count as</span><select className="input" value={status} onChange={(e) => setStatus(e.target.value as Status)}>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <div className="flex gap-2"><button className="btn-primary">Add list</button><button type="button" className="btn" onClick={() => setOn(false)}>Cancel</button></div></form>;
}
