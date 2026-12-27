"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useMe } from "@/components/Shell";
import { Bar, Stat } from "@/components/ui";
import { useData } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { isOverdue, Task, today } from "@/lib/types";

export default function Dashboard() {
  const me = useMe(), { clients, tasks, people, loading, error } = useData();
  const [mine, setMine] = useState(false);
  const [activity, setActivity] = useState<{ id: number; message: string; created_at: string }[]>([]);
  useEffect(() => { supabase.from("activity").select("*").order("created_at", { ascending: false }).limit(10).then(({ data }) => setActivity(data ?? [])); }, []);
  if (loading) return <p>Loading…</p>;
  if (error) return <p className="text-red-600">{error}</p>;
  const t = mine ? tasks.filter((x) => x.assignee_id === me.id) : tasks;
  const open = t.filter((x) => x.status !== "completed");
  const shownClients = mine ? clients.filter((c) => t.some((x) => x.client_id === c.id)) : clients;
  const upcoming = open.filter((x) => x.deadline && x.deadline >= today() && x.deadline <= today(5));
  const clientName = (x: Task) => clients.find((c) => c.id === x.client_id)?.name;
  const load = people.filter((p) => p.active).map((p) => ({ p, n: tasks.filter((x) => x.assignee_id === p.id && x.status !== "completed").length }));
  const max = Math.max(1, ...load.map((l) => l.n));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-semibold">{mine ? "My Dashboard" : "Agency Dashboard"}</h1>
        <button className="btn" onClick={() => setMine(!mine)}>{mine ? "Show agency view" : "Show my dashboard"}</button></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active clients" value={shownClients.filter((c) => c.status === "active").length} />
        <Stat label="Tasks due today" value={open.filter((x) => x.deadline === today()).length} />
        <Stat label="Overdue tasks" value={t.filter(isOverdue).length} warn />
        <Stat label="In progress" value={t.filter((x) => x.status === "in_progress").length} />
        <Stat label="Completed tasks" value={t.filter((x) => x.status === "completed").length} />
        <Stat label="Under review" value={t.filter((x) => x.status === "under_review").length} />
        <Stat label="Due in 5 days" value={upcoming.length} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card"><h2 className="mb-3 font-semibold">Upcoming deadlines</h2>
          {upcoming.length === 0 && <p className="label">Nothing due in the next 5 days.</p>}
          {upcoming.map((x) => <Link key={x.id} href="/tasks" className="flex justify-between gap-2 py-1 text-sm"><span>{x.title} · {clientName(x)}</span><span>{x.deadline}</span></Link>)}</section>
        <section className="card"><h2 className="mb-3 font-semibold">Client progress (tasks completed)</h2>
          {shownClients.map((c) => { const all = t.filter((x) => x.client_id === c.id), done = all.filter((x) => x.status === "completed").length;
            return <Link key={c.id} href={`/clients/${c.id}`}><Bar label={c.name} value={done} max={all.length} note={`${done}/${all.length}`} /></Link>; })}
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
