"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/components/Shell";
import TaskForm from "@/components/TaskForm";
import { Bar, Stat } from "@/components/ui";
import { useData } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { fmtDate, isManager, isOverdue, Task, today } from "@/lib/types";

export default function Dashboard() {
  const me = useMe(), { clients, tasks, people, lists, loading, error, reload } = useData();
  const [adding, setAdding] = useState(false);
  const [mine, setMine] = useState(false);
  const [activity, setActivity] = useState<{ id: number; message: string; created_at: string }[]>([]);
  useEffect(() => { supabase.from("activity").select("*").order("created_at", { ascending: false }).limit(10).then(({ data }) => setActivity(data ?? [])); }, [tasks]);
  if (loading) return <p>Loading…</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  const t = mine ? tasks.filter((x) => x.assignee_id === me.id) : tasks;
  const open = t.filter((x) => x.status !== "completed");
  const shownClients = mine ? clients.filter((c) => t.some((x) => x.client_id === c.id)) : clients;
  const upcoming = open.filter((x) => x.deadline && x.deadline >= today() && x.deadline <= today(5));
  const clientName = (x: Task) => clients.find((c) => c.id === x.client_id)?.name;
  const load = people.filter((p) => p.active).map((p) => ({ p, n: tasks.filter((x) => x.assignee_id === p.id && x.status !== "completed").length }));
  const max = Math.max(1, ...load.map((l) => l.n));
  const attention = shownClients.map((c) => ({ c, late: t.filter((x) => x.client_id === c.id && isOverdue(x)) }))
    .filter((a) => a.late.length).sort((a, b) => b.late.length - a.late.length);
  const dueToday = open.filter((x) => x.deadline === today());
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-semibold">{mine ? "My Dashboard" : "Agency Dashboard"}</h1>
        <div className="flex gap-2"><button className="btn" onClick={() => setMine(!mine)}>{mine ? "Show agency view" : "Show my dashboard"}</button>
          {isManager(me) && <button className="btn-primary" onClick={() => setAdding(true)}>+ New card</button>}</div></div>
      {adding && <TaskForm clients={clients} people={people} lists={lists} onClose={() => setAdding(false)} onSaved={reload} />}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active clients" value={shownClients.filter((c) => c.status === "active").length} />
        <Stat label="Tasks due today" value={open.filter((x) => x.deadline === today()).length} />
        <Stat label="Overdue tasks" value={t.filter(isOverdue).length} warn />
        <Stat label="In progress" value={t.filter((x) => x.status === "in_progress").length} />
        <Stat label="Completed tasks" value={t.filter((x) => x.status === "completed").length} />
        <Stat label="Under review" value={t.filter((x) => x.status === "under_review").length} />
        <Stat label="Due in 5 days" value={upcoming.length} />
        <Stat label="Unassigned" value={open.filter((x) => !x.assignee_id).length} warn />
      </div>
      <section className="card"><h2 className="mb-2 font-bold">Needs attention</h2>
        {!attention.length && <p className="label">No overdue tasks.</p>}
        {attention.map(({ c, late }) => <Link key={c.id} href={`/boards/${c.id}`} className="flex justify-between gap-3 border-t border-neutral-200 py-2 text-sm dark:border-neutral-800">
          <span><b>{c.name}</b>: {late.length} overdue ({late.map((x) => x.title).join(", ")})</span>
          <span className={`font-bold ${late.length > 1 ? "text-red-600" : "text-amber-600"}`}>{late.length > 1 ? "High" : "Medium"}</span></Link>)}</section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card"><h2 className="mb-3 font-bold">Today&apos;s tasks</h2>
          {!dueToday.length && <p className="label">Nothing due today.</p>}
          {dueToday.map((x) => <Link key={x.id} href="/tasks" className="block py-1 text-sm">{x.title} · {clientName(x)}</Link>)}</section>
        <section className="card"><h2 className="mb-3 font-semibold">Upcoming deadlines</h2>
          {upcoming.length === 0 && <p className="label">Nothing due in the next 5 days.</p>}
          {upcoming.map((x) => <Link key={x.id} href="/tasks" className="flex justify-between gap-2 py-1 text-sm"><span>{x.title} · {clientName(x)}</span><span>{fmtDate(x.deadline!)}</span></Link>)}</section>
        <section className="card"><h2 className="mb-3 font-semibold">Client progress (tasks completed)</h2>
          {shownClients.map((c) => { const all = t.filter((x) => x.client_id === c.id), done = all.filter((x) => x.status === "completed").length;
            return <Link key={c.id} href={`/boards/${c.id}`}><Bar label={c.name} value={done} max={all.length} note={`${done}/${all.length}`} /></Link>; })}
          {!shownClients.length && <p className="label">No clients yet.</p>}</section>
        {!mine && <section className="card"><h2 className="mb-3 font-semibold">Team workload (open tasks)</h2>
          {load.map(({ p, n }) => <Bar key={p.id} label={p.full_name} value={n} max={max} note={String(n)} />)}</section>}
        <section className="card"><h2 className="mb-3 font-semibold">Recent activity</h2>
          {!activity.length && <p className="label">No activity yet.</p>}
          {activity.map((a) => <div key={a.id} className="py-1 text-sm">{a.message} <span className="text-neutral-500">· {new Date(a.created_at).toLocaleString()}</span></div>)}</section>
      </div>
    </div>
  );
}
