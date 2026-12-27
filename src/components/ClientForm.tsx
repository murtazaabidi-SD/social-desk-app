"use client";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Client, Profile } from "@/lib/types";
import { Field, Modal } from "./ui";

const TEXT = [["name", "Client name *"], ["contact_name", "Contact person"], ["contact_email", "Contact email"], ["contact_phone", "Contact phone"],
  ["website", "Website"], ["industry", "Industry"], ["platforms", "Social platforms"], ["services", "Services"]];
const LONG = [["strategy", "Marketing strategy"], ["design_guide", "Design guide"], ["brand_guidelines", "Brand guidelines"], ["drive_links", "Google Drive links"], ["notes", "Important notes"]];
const TARGETS = ["static", "carousel", "reel", "story"];

export default function ClientForm({ client, people, memberIds, onClose, onSaved }:
  { client?: Client; people: Profile[]; memberIds: string[]; onClose: () => void; onSaved: () => void }) {
  const [team, setTeam] = useState(memberIds), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const f = new FormData(e.currentTarget), row: Record<string, unknown> = { status: f.get("status") };
    for (const [k] of [...TEXT, ...LONG]) row[k] = String(f.get(k) ?? "").trim() || null;
    for (const k of ["start_date", "end_date"]) row[k] = f.get(k) || null;
    for (const k of TARGETS) row[`target_${k}`] = Number(f.get(`target_${k}`)) || 0;
    const res = client ? await supabase.from("clients").update(row).eq("id", client.id).select("id").single()
      : await supabase.from("clients").insert(row).select("id").single();
    if (res.error) { setError(res.error.message); setBusy(false); return; }
    const id = res.data.id;
    const added = team.filter((u) => !memberIds.includes(u)), removed = memberIds.filter((u) => !team.includes(u));
    const a = added.length ? await supabase.from("client_members").insert(added.map((user_id) => ({ client_id: id, user_id }))) : null;
    const r = removed.length ? await supabase.from("client_members").delete().eq("client_id", id).in("user_id", removed) : null;
    if (a?.error || r?.error) alert("Client saved, but the team was not fully updated: " + (a?.error || r?.error)!.message);
    onSaved(); onClose();
  }
  return (
    <Modal title={client ? "Edit client" : "Add client"} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {TEXT.map(([k, l]) => <Field key={k} label={l}><input className="input" name={k} required={k === "name"} defaultValue={client?.[k] ?? ""} /></Field>)}
        <Field label="Status"><select className="input" name="status" defaultValue={client?.status ?? "active"}>{["active", "onboarding", "paused", "ended"].map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Project start"><input className="input" type="date" name="start_date" defaultValue={client?.start_date ?? ""} /></Field>
        <Field label="Project end"><input className="input" type="date" name="end_date" defaultValue={client?.end_date ?? ""} /></Field>
        {TARGETS.map((k) => <Field key={k} label={`Monthly ${k} target`}><input className="input" type="number" min={0} name={`target_${k}`} defaultValue={client?.[`target_${k}`] ?? 0} /></Field>)}
        {LONG.map(([k, l]) => <Field key={k} label={l} wide><textarea className="input" name={k} rows={2} defaultValue={client?.[k] ?? ""} /></Field>)}
        <fieldset className="sm:col-span-2"><legend className="label">Assigned team</legend>
          {people.filter((p) => p.active).map((p) => <label key={p.id} className="mr-4 inline-block text-sm"><input type="checkbox" checked={team.includes(p.id)}
            onChange={(e) => setTeam(e.target.checked ? [...team, p.id] : team.filter((x) => x !== p.id))} /> {p.full_name}</label>)}</fieldset>
        {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <button className="btn-primary sm:col-span-2" disabled={busy}>Save client</button>
      </form>
    </Modal>
  );
}
