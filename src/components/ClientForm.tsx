"use client";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import { type Client, isAdmin, isManager, type Profile } from "@/lib/types";
import PlatformPicker from "./PlatformPicker";
import { useMe } from "./Shell";
import { Field, Modal } from "./ui";

const TEXT = [["name", "Client name *"], ["contact_name", "Contact person"], ["contact_email", "Contact email"], ["contact_phone", "Contact phone"],
  ["website", "Website"], ["industry", "Industry"], ["services", "Services"]];
const BRAND = [["strategy", "Marketing strategy"], ["design_guide", "Design guide"], ["brand_guidelines", "Brand guidelines"], ["drive_links", "Google Drive links"]];
const TARGETS = ["static", "carousel", "reel", "story"];

/** Managers edit everything (only an administrator assigns people); an assigned executive edits the brand fields. */
export default function ClientForm({ client, people, memberIds, onClose, onSaved }:
  { client?: Client; people: Profile[]; memberIds: string[]; onClose: () => void; onSaved: () => void }) {
  const me = useMe(), full = isManager(me), admin = isAdmin(me);
  const [team, setTeam] = useState(memberIds), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError("");
    const f = new FormData(e.currentTarget), row: Record<string, any> = {};
    for (const [k] of BRAND) row[k] = String(f.get(k) ?? "").trim() || null;
    if (full) {
      for (const k of [...TEXT.map((x) => x[0]), "platforms", "notes"]) row[k] = String(f.get(k) ?? "").trim() || null;
      for (const k of ["start_date", "end_date"]) row[k] = f.get(k) || null;
      for (const k of TARGETS) row[`target_${k}`] = Number(f.get(`target_${k}`)) || 0;
      row.status = f.get("status");
      if (row.start_date && row.end_date && row.end_date < row.start_date) { setError("The project end cannot be before the start."); return; }
    }
    setBusy(true);
    const res = client ? await supabase.from("clients").update(row).eq("id", client.id).select("id").single()
      : await supabase.from("clients").insert(row).select("id").single();
    if (res.error) { setError(res.error.message); setBusy(false); return; }
    if (admin) {
      const id = res.data.id, added = team.filter((u) => !memberIds.includes(u)), removed = memberIds.filter((u) => !team.includes(u));
      const a = added.length ? await supabase.from("client_members").insert(added.map((user_id) => ({ client_id: id, user_id }))) : null;
      const r = removed.length ? await supabase.from("client_members").delete().eq("client_id", id).in("user_id", removed) : null;
      if (a?.error || r?.error) alert("Client saved, but the team was not fully updated: " + (a?.error || r?.error)!.message);
    }
    onSaved(); onClose();
  }
  return (
    <Modal title={!client ? "Add client" : full ? "Edit client" : `Brand material for ${client.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {full && <>
          {TEXT.map(([k, l]) => <Field key={k} label={l}><input className="input" name={k} required={k === "name"} defaultValue={client?.[k] ?? ""} /></Field>)}
          <Field label="Status"><select className="input" name="status" defaultValue={client?.status ?? "active"}>{["active", "onboarding", "paused", "ended"].map((s) => <option key={s}>{s}</option>)}</select></Field>
          <PlatformPicker value={client?.platforms} />
          <Field label="Project start"><input className="input" type="date" name="start_date" defaultValue={client?.start_date ?? ""} /></Field>
          <Field label="Project end"><input className="input" type="date" name="end_date" defaultValue={client?.end_date ?? ""} /></Field>
          {TARGETS.map((k) => <Field key={k} label={`Monthly ${k} target`}><input className="input" type="number" min={0} name={`target_${k}`} defaultValue={client?.[`target_${k}`] ?? 0} /></Field>)}</>}
        {admin && <fieldset className="sm:col-span-2"><legend className="label">Assigned team (they get access to this client)</legend>
          {people.filter((p) => p.active || memberIds.includes(p.id)).map((p) => <label key={p.id} className="mr-4 mb-1 inline-block text-sm"><input type="checkbox" checked={team.includes(p.id)}
            onChange={(e) => setTeam(e.target.checked ? [...team, p.id] : team.filter((x) => x !== p.id))} /> {p.full_name}</label>)}</fieldset>}
        {BRAND.map(([k, l]) => <Field key={k} label={l} wide><textarea className="input" name={k} rows={full ? 2 : 4} defaultValue={client?.[k] ?? ""} /></Field>)}
        {full && <Field label="Important notes" wide><textarea className="input" name="notes" rows={2} defaultValue={client?.notes ?? ""} /></Field>}
        <p className="label sm:col-span-2">{client ? "Upload files under the client's Brand & files tab." : "After saving, open the client's Brand & files tab to upload files. An assigned executive can do this too."}</p>
        {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? "Saving" : full ? "Save client" : "Save"}</button>
      </form>
    </Modal>
  );
}
