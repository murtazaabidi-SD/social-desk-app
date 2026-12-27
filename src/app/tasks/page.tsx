"use client";
import TaskBoard from "@/components/TaskBoard";
import { useData } from "@/lib/data";
export default function Tasks() {
  const data = useData();
  if (data.loading) return <p>Loading…</p>;
  return <div className="space-y-4"><h1 className="text-2xl font-semibold">All cards</h1>{data.error && <p className="text-red-600">{data.error}</p>}<TaskBoard data={data} /></div>;
}
