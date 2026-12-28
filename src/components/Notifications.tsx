"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Modal } from "./ui";

type Row = { id: string; task_id: string; actor_id: string | null; body: string; read_at: string | null; created_at: string };

/** Shows who tagged you. Checks every minute and whenever the tab is opened again. */
export default function Notifications() {
  const router = useRouter(), [rows, setRows] = useState<Row[]>([]), [open, setOpen] = useState(false), [error, setError] = useState("");
  const [cards, setCards] = useState<Record<string, { title: string; client_id: string }>>({}), [names, setNames] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const { data, error } = await supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
    if (error) { setError(error.message); return; }
    const list = data as Row[];
    if (list.length) {
      const actors = [...new Set(list.map((r) => r.actor_id).filter((x): x is string => !!x))];
      const [t, p] = await Promise.all([supabase.from("tasks").select("id,title,client_id").in("id", [...new Set(list.map((r) => r.task_id))]), supabase.from("profiles").select("id,full_name").in("id", actors)]);
      setCards(Object.fromEntries((t.data ?? []).map((x) => [x.id, x]))); setNames(Object.fromEntries((p.data ?? []).map((x) => [x.id, x.full_name])));
    }
    setError(""); setRows(list);
  }, []);
  useEffect(() => {
    load();
    const refresh = () => { if (document.visibilityState === "visible") load(); }, timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [load]);
  async function markRead(ids: string[]) {
    if (!ids.length) return;
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", ids);
    if (error) setError(error.message); else load();
  }
  const unread = rows.filter((r) => !r.read_at);
  return (
    <>
      <button className="btn mt-3 flex w-full items-center justify-between gap-2" onClick={() => { setOpen(true); load(); }}>Notifications
        {unread.length > 0 && <span className="rounded-full bg-red-700 px-2 text-xs font-bold text-white" aria-label={`${unread.length} unread`}>{unread.length}</span>}</button>
      {open && <div className="text-black dark:text-white"><Modal title="Notifications" onClose={() => setOpen(false)}>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {unread.length > 0 && <button className="btn mb-3" onClick={() => markRead(unread.map((r) => r.id))}>Mark all as read</button>}
        {!rows.length && !error && <p className="label">Nothing yet. You will see it here when someone tags you on a card.</p>}
        {rows.map((r) => { const card = cards[r.task_id]; return (
          <button key={r.id} disabled={!card} className={`mb-2 block w-full rounded-lg border p-3 text-left text-sm ${r.read_at ? "border-neutral-200 dark:border-neutral-800" : "border-l-4 border-neutral-300 border-l-brand font-medium dark:border-neutral-700 dark:border-l-brand"}`}
            onClick={() => { if (!r.read_at) markRead([r.id]); setOpen(false); router.push(`/boards/${card.client_id}?card=${r.task_id}`); }}>
            <b>{(r.actor_id && names[r.actor_id]) || "Someone"}</b> tagged you on <b>{card?.title ?? "a card"}</b>
            <span className="mt-1 block break-words whitespace-pre-wrap">{r.body}</span>
            <span className="text-xs text-neutral-500">{new Date(r.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}{r.read_at ? "" : " · New"}</span></button>); })}
      </Modal></div>}
    </>
  );
}
