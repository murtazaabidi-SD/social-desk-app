"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { BoardList, ChecklistItem, Client, Profile, Task } from "./types";

type Data = { clients: Client[]; tasks: Task[]; people: Profile[]; members: { client_id: string; user_id: string }[]; lists: BoardList[]; checks: ChecklistItem[] };

/** Supabase returns at most 1000 rows per request, so read every page. */
async function all(table: string, ...order: string[]): Promise<any[]> {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    let q: any = supabase.from(table).select("*");
    for (const o of order) q = q.order(o);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

/** Loads what the signed-in user is allowed to see (RLS filters rows). */
export function useData() {
  const [data, setData] = useState<Data>({ clients: [], tasks: [], people: [], members: [], lists: [], checks: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const [clients, tasks, people, members, lists, checks] = await Promise.all([
        all("clients", "name", "id"), all("tasks", "position", "id"), all("profiles", "full_name", "id"),
        all("client_members", "client_id", "user_id"), all("lists", "position", "id"), all("checklist_items", "created_at", "id")]);
      setError(""); setData({ clients, tasks, people, members, lists, checks });
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load data."); }
    setLoading(false);
  }, []);
  useEffect(() => {
    reload();
    const refresh = () => { if (document.visibilityState === "visible") reload(); };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [reload]);
  return { ...data, loading, error, reload };
}
