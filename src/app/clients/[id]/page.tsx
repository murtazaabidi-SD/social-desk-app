"use client";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import ClientFiles from "@/components/ClientFiles";
import ClientForm from "@/components/ClientForm";
import { useMe } from "@/components/Shell";
import TaskBoard from "@/components/TaskBoard";
import { useData } from "@/lib/data";
import { supabase } from "@/lib/supabase";
import { isManager } from "@/lib/types";

const TABS = ["Overview", "Board", "Brand & files"];
export default function ClientProfile() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), me = useMe(), data = useData();
  const [tab, setTab] = useState("Overview"), [editing, setEditing] = useState(false);
  if (data.loading) return <p>Loading…</p>;
  const c = data.clients.find((x) => x.id === id);
  if (!c) return <p>Client not found, or you do not have access.</p>;
  const memberIds = data.members.filter((m) => m.client_id === id).map((m) => m.user_id);
  const canEdit = isManager(me) || (me.role === "exec" && memberIds.includes(me.id));
  async function remove() {
    if (!confirm(`Delete ${c!.name} and all of its tasks? This cannot be undone.`)) return;
    const { error } = await supabase.from("clients").delete().eq("id", id);
    if (error) alert(error.message); else router.push("/clients");
  }
  const info = (rows: [string, unknown][]) => <dl className="card grid gap-3 sm:grid-cols-2">{rows.map(([k, v]) =>
    <div key={k}><dt className="label">{k}</dt><dd className="text-sm break-words whitespace-pre-wrap">{String(v ?? "") || "—"}</dd></div>)}</dl>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-semibold">{c.name}</h1>
        <div className="flex gap-2">{canEdit && <button className="btn" onClick={() => setEditing(true)}>{isManager(me) ? "Edit client" : "Edit brand material"}</button>}
          {me.role === "admin" && <button className="btn text-red-600" onClick={remove}>Delete</button>}</div></div>
      <div className="flex gap-2">{TABS.map((t) => <button key={t} className={t === tab ? "btn-primary" : "btn"} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === "Overview" && info([["Status", c.status], ["Contact", [c.contact_name, c.contact_email, c.contact_phone].filter(Boolean).join(" · ")], ["Website", c.website],
        ["Industry", c.industry], ["Project dates", `${c.start_date ?? "?"} to ${c.end_date ?? "?"}`], ["Platforms", c.platforms], ["Services", c.services],
        ["Monthly targets", `${c.target_static} statics, ${c.target_carousel} carousels, ${c.target_reel} reels, ${c.target_story} stories`],
        ["Team", data.people.filter((p) => memberIds.includes(p.id)).map((p) => p.full_name).join(", ")]])}
      {tab === "Board" && <TaskBoard data={data} clientId={id} />}
      {tab === "Brand & files" && <ClientFiles client={c} canEdit={canEdit} />}
      {editing && <ClientForm client={c} people={data.people} memberIds={memberIds} onClose={() => setEditing(false)} onSaved={data.reload} />}
    </div>
  );
}
