"use client";
import { useState } from "react";
import type { useData } from "@/lib/data";
import { isManager, isOverdue, Status, STATUSES, Task } from "@/lib/types";
import { useMe } from "./Shell";
import TaskForm from "./TaskForm";

export default function TaskBoard({ data, clientId }: { data: ReturnType<typeof useData>; clientId?: string }) {
  const me = useMe(), { clients, tasks, people, reload } = data;
  const [scope, setScope] = useState(clientId ? "all" : "mine"), [view, setView] = useState("List"), [q, setQ] = useState(""), [status, setStatus] = useState("");
  const [open, setOpen] = useState<Task | "new" | null>(null), [month, setMonth] = useState(() => new Date());
  const shown = tasks.filter((t) => (!clientId || t.client_id === clientId) && (scope === "all" || (scope === "mine" ? t.assignee_id === me.id : t.assignee_id !== me.id && !!t.assignee_id))
    && (!status || t.status === status) && t.title.toLowerCase().includes(q.toLowerCase()));
  const name = (t: Task) => `${clients.find((c) => c.id === t.client_id)?.name ?? ""} · ${people.find((p) => p.id === t.assignee_id)?.full_name ?? "Unassigned"}`;
  const item = (t: Task) => <button key={t.id} onClick={() => setOpen(t)} className="card w-full !p-3 text-left text-sm">
    <div className="font-medium">{t.title}</div><div className="text-neutral-500">{name(t)}</div>
    <div className={isOverdue(t) ? "text-red-600" : "text-neutral-500"}>{STATUSES[t.status]} · {t.priority}{t.deadline ? ` · ${isOverdue(t) ? "Overdue " : "Due "}${t.deadline}` : ""}</div></button>;
  const y = month.getFullYear(), m = month.getMonth(), lead = new Date(y, m, 1).getDay(), len = new Date(y, m + 1, 0).getDate();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {[["mine", "My tasks"], ["team", "Team tasks"], ["all", "All tasks"]].map(([k, l]) => <button key={k} className={scope === k ? "btn-primary" : "btn"} onClick={() => setScope(k)}>{l}</button>)}
        <span className="flex-1" />
        {["List", "Kanban", "Calendar"].map((v) => <button key={v} className={view === v ? "btn-primary" : "btn"} onClick={() => setView(v)}>{v}</button>)}
        {isManager(me) && <button className="btn-primary" onClick={() => setOpen("new")}>New task</button>}
      </div>
      <div className="flex gap-2"><input className="input" placeholder="Search tasks" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input !w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      {view === "List" && <div className="space-y-2">{shown.map(item)}{!shown.length && <p className="label">No tasks here.</p>}</div>}
      {view === "Kanban" && <div className="flex gap-3 overflow-x-auto">{(Object.keys(STATUSES) as Status[]).map((s) =>
        <div key={s} className="w-64 shrink-0 space-y-2"><h3 className="text-sm font-semibold">{STATUSES[s]} ({shown.filter((t) => t.status === s).length})</h3>{shown.filter((t) => t.status === s).map(item)}</div>)}</div>}
      {view === "Calendar" && <div>
        <div className="mb-2 flex items-center gap-2"><button className="btn" onClick={() => setMonth(new Date(y, m - 1, 1))}>Previous</button>
          <b>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b><button className="btn" onClick={() => setMonth(new Date(y, m + 1, 1))}>Next</button></div>
        <div className="overflow-x-auto"><div className="grid min-w-[700px] grid-cols-7 gap-1">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="label">{d}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={"b" + i} />)}
          {Array.from({ length: len }, (_, i) => { const d = `${y}-${String(m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`; return (
            <div key={d} className="card min-h-24 !p-1 text-xs"><div>{i + 1}</div>{shown.filter((t) => t.deadline === d).map((t) =>
              <button key={t.id} onClick={() => setOpen(t)} className={`block w-full truncate text-left ${isOverdue(t) ? "text-red-600" : "font-semibold underline decoration-brand decoration-2"}`}>{t.title}</button>)}</div>); })}
        </div></div></div>}
      {open && <TaskForm task={open === "new" ? undefined : open} clientId={clientId} clients={clients} people={people} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}
