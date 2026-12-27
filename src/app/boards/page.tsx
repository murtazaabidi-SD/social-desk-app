"use client";
import Link from "next/link";
import { useState } from "react";
import ClientForm from "@/components/ClientForm";
import { useMe } from "@/components/Shell";
import { useData } from "@/lib/data";
import { isManager, isOverdue } from "@/lib/types";

export default function Boards() {
  const me = useMe(), { clients, tasks, people, members, loading, error, reload } = useData(), [adding, setAdding] = useState(false);
  if (loading) return <p>Loading…</p>;
  const tile = "block min-h-32 rounded-xl border-l-8 border-brand bg-black p-4 text-white hover:bg-neutral-800 dark:bg-neutral-900";
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-extrabold">Boards</h1>{isManager(me) && <button className="btn-primary" onClick={() => setAdding(true)}>Add client board</button>}</div>
      {error && <p className="text-red-600">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Link href="/tasks" className="block min-h-32 rounded-xl bg-brand p-4 text-black"><b className="text-lg">All clients</b><p className="mt-1 text-sm">Every card on one board</p><p className="mt-5 text-sm font-semibold">{tasks.filter((t) => t.status !== "completed").length} open</p></Link>
        {clients.filter((c) => c.status !== "ended").map((c) => { const t = tasks.filter((x) => x.client_id === c.id), done = t.filter((x) => x.status === "completed").length, late = t.filter(isOverdue).length, team = members.filter((m) => m.client_id === c.id).length; return (
          <Link key={c.id} href={`/boards/${c.id}`} className={tile}><b className="text-lg break-words">{c.name}</b><p className="mt-1 text-sm text-neutral-300">{team} team {team === 1 ? "member" : "members"}</p>
            <p className="mt-5 text-sm">{t.length - done} open, {done} completed{late > 0 && <span className="ml-2 rounded bg-red-700 px-1.5 py-0.5 text-xs font-semibold">{late} overdue</span>}</p></Link>); })}
      </div>
      {!clients.length && <p className="label">{isManager(me) ? "Add a client to create its board." : "Boards appear here when you are assigned to a client."}</p>}
      {adding && <ClientForm people={people} memberIds={[]} onClose={() => setAdding(false)} onSaved={reload} />}
    </div>
  );
}
