"use client";
import { useState } from "react";
import { useMe } from "@/components/Shell";
import MemberForm from "@/components/MemberForm";
import TaskForm from "@/components/TaskForm";
import { useData } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { fmtDate, isOverdue, Profile, Role, ROLES, STATUSES, Task } from "@/lib/types";

export default function Team() {
  const me = useMe(), { clients, tasks, people, members, lists, loading, error, reload } = useData();
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(""), [task, setTask] = useState<Task | null>(null);
  if (loading) return <p>Loading…</p>;
  async function update(p: Profile, change: Partial<Profile>) {
    const { error } = await supabase.from("profiles").update(change).eq("id", p.id);
    if (error) alert(error.message); else reload();
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-between"><h1 className="text-2xl font-extrabold">Team</h1>{me.role === "admin" && <button className="btn-primary" onClick={() => setAdding(true)}>Add members</button>}</div>
      {adding && <MemberForm onClose={() => setAdding(false)} onSaved={reload} />}
      {error && <p className="text-red-600">{error}</p>}
      {me.role !== "admin" && me.role !== "senior_exec" && <p className="label">Task counts include only the work you can see.</p>}
      {people.map((p) => { const mine = tasks.filter((t) => t.assignee_id === p.id), pending = mine.filter((t) => t.status !== "completed");
        const theirClients = clients.filter((c) => members.some((m) => m.client_id === c.id && m.user_id === p.id));
        return (
          <div key={p.id} className="card text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><b>{p.full_name}</b> <span className="text-neutral-500">{p.email}{p.active ? "" : " · not approved"}</span></div>
              {me.role === "admin" && p.id !== me.id ? <div className="flex gap-2">
                <select className="input" value={p.role} onChange={(e) => update(p, { role: e.target.value as Role })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <button className="btn" onClick={() => update(p, { active: !p.active })}>{p.active ? "Deactivate" : "Approve"}</button></div> : <span>{ROLES[p.role]}</span>}
            </div>
            <p className="mt-2">Clients: {theirClients.map((c) => c.name).join(", ") || "none"}</p>
            <p>Assigned {mine.length} · Completed {mine.length - pending.length} · Pending {pending.length} · <span className="text-red-600">Overdue {mine.filter(isOverdue).length}</span></p>
            <button className="btn mt-2" onClick={() => setOpenId(openId === p.id ? "" : p.id)}>{openId === p.id ? "Hide workload" : "Show workload"}</button>
            {openId === p.id && pending.map((t) => <button key={t.id} className="block py-1 text-left font-semibold underline decoration-brand decoration-2" onClick={() => setTask(t)}>{t.title} · {STATUSES[t.status]} · {t.deadline ? fmtDate(t.deadline) : "no deadline"}</button>)}
          </div>); })}
      {task && <TaskForm task={task} clients={clients} people={people} lists={lists} onClose={() => setTask(null)} onSaved={reload} />}
    </div>
  );
}
