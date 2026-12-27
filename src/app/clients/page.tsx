"use client";
import Link from "next/link";
import { useState } from "react";
import ClientForm from "@/components/ClientForm";
import { useMe } from "@/components/Shell";
import { useData } from "@/lib/data";
import { isManager, isOverdue } from "@/lib/types";

export default function Clients() {
  const me = useMe(), { clients, tasks, people, loading, error, reload } = useData();
  const [q, setQ] = useState(""), [adding, setAdding] = useState(false);
  if (loading) return <p>Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex justify-between"><h1 className="text-2xl font-semibold">Clients</h1>{isManager(me) && <button className="btn-primary" onClick={() => setAdding(true)}>Add client</button>}</div>
      {error && <p className="text-red-600">{error}</p>}
      <input className="input" placeholder="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="card overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr className="text-neutral-500"><th className="py-2">Client</th><th>Industry</th><th>Status</th><th>Open tasks</th><th>Overdue</th></tr></thead>
        <tbody>{clients.filter((c) => c.name.toLowerCase().includes(q.toLowerCase())).map((c) => { const t = tasks.filter((x) => x.client_id === c.id); return (
          <tr key={c.id} className="border-t border-neutral-200 dark:border-neutral-800"><td className="py-2"><Link className="font-semibold underline decoration-brand decoration-2" href={`/clients/${c.id}`}>{c.name}</Link></td>
            <td>{c.industry}</td><td>{c.status}</td><td>{t.filter((x) => x.status !== "completed").length}</td><td className="text-red-600">{t.filter(isOverdue).length || ""}</td></tr>); })}</tbody>
      </table>{!clients.length && <p className="label">No clients yet.</p>}</div>
      {adding && <ClientForm people={people} memberIds={[]} onClose={() => setAdding(false)} onSaved={reload} />}
    </div>
  );
}
