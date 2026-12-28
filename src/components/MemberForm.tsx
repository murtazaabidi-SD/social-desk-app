"use client";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import { type Role, ROLES } from "@/lib/types";
import { Modal } from "./ui";

type Row = { key: number; full_name: string; email: string; role: Role; error?: string };
type Created = { name: string; email: string; password: string };
let nextKey = 1;
const blank = (): Row => ({ key: nextKey++, full_name: "", email: "", role: "exec" });
const makePassword = () => {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789"; // 54 characters, none easily confused
  let out = "";
  while (out.length < 14) for (const n of crypto.getRandomValues(new Uint8Array(20))) if (n < 216 && out.length < 14) out += letters[n % 54];
  return out + "-7aB"; // satisfies stricter Supabase password settings
};

/** Creates real logins in Supabase Authentication through /api/members (administrators only). */
export default function MemberForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank()]), [created, setCreated] = useState<Created[]>([]);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const change = (key: number, part: Partial<Row>) => setRows((r) => r.map((x) => (x.key === key ? { ...x, ...part, error: undefined } : x)));
  async function submit(e: FormEvent) {
    e.preventDefault(); setError(""); setCopied(false);
    const filled = rows.filter((r) => r.full_name.trim() || r.email.trim());
    if (!filled.length) { setError("Enter at least one person."); return; }
    if (filled.some((r) => !r.full_name.trim() || !r.email.trim())) { setError("Each person needs a name and an email."); return; }
    setBusy(true);
    const { data } = await supabase.auth.getSession(), left: Row[] = [];
    for (const r of filled) {
      const person = { full_name: r.full_name.trim(), email: r.email.trim().toLowerCase(), role: r.role, password: makePassword() };
      try {
        const res = await fetch("/api/members", { method: "POST", body: JSON.stringify(person), headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` } });
        const result = await res.json().catch(() => ({ error: "The server did not respond properly." }));
        if (!res.ok) throw new Error(result.error);
        setCreated((c) => [...c, { name: person.full_name, email: person.email, password: person.password }]);
      } catch (err) { left.push({ ...r, error: err instanceof Error ? err.message : "Could not add this person." }); }
    }
    setRows(left); setBusy(false); onSaved();
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(created.map((c) => `${c.name}\nEmail: ${c.email}\nTemporary password: ${c.password}`).join("\n\n")); setCopied(true); }
    catch { setError("Copying was blocked. Select the text and copy it yourself."); }
  };
  const close = () => { if (!busy && (!created.length || copied || confirm("These passwords are shown only once. Have you saved them?"))) onClose(); };
  return (
    <Modal title="Add team members" onClose={close}>
      {created.length > 0 && <section className="mb-5 rounded-lg border-2 border-brand p-3 text-sm"><h3 className="font-bold">{created.length} {created.length === 1 ? "login" : "logins"} created</h3>
        <p className="mb-2">Send each person their own details privately. These passwords are shown only once, and each person should use Change password after signing in.</p>
        {created.map((c) => <p key={c.email} className="border-t border-neutral-200 py-1.5 break-words dark:border-neutral-800"><b>{c.name}</b> · {c.email} · <code>{c.password}</code></p>)}
        <div className="mt-2 flex gap-2"><button className="btn-primary" onClick={copy}>{copied ? "Copied" : "Copy all"}</button><button className="btn" onClick={close}>Done</button>{!rows.length && <button className="btn" onClick={() => setRows([blank()])}>Add more</button>}</div></section>}
      {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
      {rows.length > 0 && <form onSubmit={submit} className="space-y-3">
        <p className="text-sm">Fill in as many people as you like. Each one gets a login in Supabase automatically, with a temporary password.</p>
        {rows.map((r, i) => <div key={r.key} className="grid gap-2 border-t border-neutral-200 pt-3 sm:grid-cols-[1fr_1.3fr_1fr] dark:border-neutral-800">
          <input className="input" aria-label={`Full name, person ${i + 1}`} placeholder="Full name" maxLength={120} value={r.full_name} onChange={(e) => change(r.key, { full_name: e.target.value })} />
          <input className="input" type="email" aria-label={`Email, person ${i + 1}`} placeholder="Email" value={r.email} onChange={(e) => change(r.key, { email: e.target.value })} />
          <select className="input" aria-label={`Role, person ${i + 1}`} value={r.role} onChange={(e) => change(r.key, { role: e.target.value as Role })}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          {r.error && <p role="alert" className="text-sm text-red-600 sm:col-span-3">{r.error}</p>}</div>)}
        <div className="flex gap-2"><button className="btn-primary" disabled={busy}>{busy ? "Creating logins" : "Create logins"}</button><button type="button" className="btn" disabled={busy} onClick={() => setRows([...rows, blank()])}>+ Another person</button></div>
      </form>}
    </Modal>
  );
}
