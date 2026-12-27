"use client";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import Logo from "@/components/Logo";
import { supabase } from "@/lib/supabase";
export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError(error.message); else router.replace("/");
  }
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-black p-4 text-white">
      <Logo size={110} />
      <p className="text-center text-sm font-medium tracking-widest">GO ABOVE AND BEYOND - <b className="text-brand">DIGITALLY</b></p>
      <form onSubmit={submit} className="card w-full max-w-sm space-y-3 text-neutral-900 dark:text-neutral-100">
        <h1 className="text-xl font-extrabold">Social Desk</h1>
        <input className="input" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" type="password" required placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>Sign in</button>
      </form>
    </div>
  );
}
