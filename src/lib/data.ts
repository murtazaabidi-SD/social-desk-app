"use client";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Client, Profile, Task } from "./types";

/** Loads what the signed-in user is allowed to see (RLS filters rows). Supabase returns at most 1000 rows per query by default. */
export function useData() {
  const [data, setData] = useState<{ clients: Client[]; tasks: Task[]; people: Profile[]; members: { client_id: string; user_id: string }[] }>(
    { clients: [], tasks: [], people: [], members: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    const r = await Promise.all([
      supabase.from("clients").select("*").order("name"),
      supabase.from("tasks").select("*").order("deadline", { nullsFirst: false }),
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("client_members").select("*"),
    ]);
    const failed = r.find((x) => x.error);
    if (failed) setError(failed.error!.message);
    else { setError(""); setData({ clients: r[0].data!, tasks: r[1].data!, people: r[2].data!, members: r[3].data! }); }
    setLoading(false);
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return { ...data, loading, error, reload };
}
