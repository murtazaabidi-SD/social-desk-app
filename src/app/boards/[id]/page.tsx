"use client";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import TaskBoard from "@/components/TaskBoard";
import { useData } from "@/lib/data";

export default function BoardPage() {
  const { id } = useParams<{ id: string }>(), data = useData(), router = useRouter(), card = useSearchParams().get("card"), { reload } = data;
  useEffect(() => { if (card) reload(); }, [card, reload]); // a notification may point to a card added a moment ago
  if (data.loading) return <p>Loading…</p>;
  const c = data.clients.find((x) => x.id === id);
  if (!c) return <p>{data.error || "Board not found, or you do not have access."}</p>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-3"><h1 className="flex-1 text-2xl font-extrabold">{c.name}</h1><Link className="btn" href={`/clients/${id}`}>Client profile</Link><Link className="btn" href="/boards">All boards</Link></div>
    {data.error && <p className="text-red-600">{data.error}</p>}<TaskBoard key={id} data={data} clientId={id} openCard={card} onCardOpened={() => router.replace(`/boards/${id}`)} /></div>;
}
