"use client";
import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Field, Modal } from "./ui";
export default function PasswordForm({ onClose }: { onClose: () => void }) {
  const [password, setPassword] = useState(""), [again, setAgain] = useState(""), [message, setMessage] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password !== again) { setMessage("The passwords do not match."); return; }
    const { error } = await supabase.auth.updateUser({ password });
    setMessage(error ? error.message : "Password changed.");
  }
  return (
    <Modal title="Change password" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Field label="New password (at least 8 characters)"><input className="input" type="password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Field label="Repeat new password"><input className="input" type="password" required value={again} onChange={(e) => setAgain(e.target.value)} /></Field>
        {message && <p className="text-sm">{message}</p>}
        <button className="btn-primary">Save password</button>
      </form>
    </Modal>
  );
}
