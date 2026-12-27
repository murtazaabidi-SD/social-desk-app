"use client";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ROLES } from "@/lib/types";
import { Field, Modal } from "./ui";
export default function MemberForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setBusy(true); setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const { data } = await supabase.auth.getSession();
    try {
      const res = await fetch("/api/members", { method: "POST", body: JSON.stringify(body),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` } });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      onSaved(); onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the member."); setBusy(false);
    }
  }
  return (
    <Modal title="Add member" onClose={onClose}>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name"><input className="input" name="full_name" required /></Field>
        <Field label="Email"><input className="input" name="email" type="email" required /></Field>
        <Field label="Temporary password"><input className="input" name="password" minLength={8} required autoComplete="new-password" /></Field>
        <Field label="Role"><select className="input" name="role" defaultValue="exec">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {error && <p className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <button className="btn-primary sm:col-span-2" disabled={busy}>Create account</button>
      </form>
    </Modal>
  );
}
