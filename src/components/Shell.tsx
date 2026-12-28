"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, ReactNode, useContext, useEffect, useState } from "react";
import { configured, supabase } from "@/lib/supabase";
import { Profile, ROLES } from "@/lib/types";
import Logo from "./Logo";
import Notifications from "./Notifications";
import PasswordForm from "./PasswordForm";

const Ctx = createContext<Profile | null>(null);
export const useMe = () => useContext(Ctx)!;
const NAV = [["/", "Dashboard"], ["/boards", "Boards"], ["/tasks", "All cards"], ["/clients", "Clients"], ["/team", "Team"]];

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname(), router = useRouter();
  const [me, setMe] = useState<Profile | null>(null);
  const [changing, setChanging] = useState(false);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUserId(s?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    setMe(null);
    if (userId === null && path !== "/login") router.replace("/login");
    if (userId) supabase.from("profiles").select("*").eq("id", userId).single().then(({ data }) => setMe(data));
    // path is deliberately not a dependency, so navigation does not reload the profile
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);
  useEffect(() => { try { document.documentElement.classList.toggle("dark", localStorage.theme === "dark"); } catch {} }, []);
  const toggle = () => { const d = document.documentElement.classList.toggle("dark"); try { localStorage.theme = d ? "dark" : "light"; } catch {} };
  const signOut = () => supabase.auth.signOut();

  if (!configured) return <p className="p-8">Add your Supabase URL and anon key to <code>.env.local</code>, then restart. See README.md.</p>;
  if (path === "/login") return <>{children}</>;
  if (!me) return <p className="p-8">Loading…</p>;
  if (!me.active) return <div className="p-8"><p>Your account is waiting for an administrator to approve it.</p><button className="btn mt-3" onClick={signOut}>Sign out</button></div>;
  return (
    <Ctx.Provider value={me}>
      <div className="md:flex">
        <aside className="bg-black p-4 text-white md:min-h-screen md:w-56 md:shrink-0">
          <div className="mb-5"><Logo size={48} /><div className="mt-2 text-sm font-extrabold">CANVAS <span className="text-brand">DIGITAL</span></div><div className="text-xs text-neutral-400">Social Desk</div></div>
          <nav className="flex gap-1 overflow-x-auto md:flex-col">
            {NAV.map(([href, label]) => <Link key={href} href={href}
              className={`rounded-lg px-3 py-2 text-sm ${(href === "/" ? path === "/" : path.startsWith(href)) ? "bg-brand font-semibold text-black" : ""}`}>{label}</Link>)}
          </nav>
          <Notifications />
          <div className="mt-4 text-sm"><div>{me.full_name}</div><div className="label">{ROLES[me.role]}</div>
            <div className="flex flex-wrap gap-2"><button className="btn" onClick={() => setChanging(true)}>Change password</button><button className="btn" onClick={toggle}>Light / Dark</button><button className="btn" onClick={signOut}>Sign out</button></div></div>
        </aside>
        {changing && <PasswordForm onClose={() => setChanging(false)} />}
        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </Ctx.Provider>
  );
}
