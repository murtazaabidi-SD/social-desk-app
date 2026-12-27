"use client";
import { ReactNode } from "react";
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="card w-full max-w-2xl">
        <div className="mb-3 flex justify-between"><h2 className="text-lg font-semibold">{title}</h2><button className="btn" onClick={onClose}>Close</button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) =>
  <label className={wide ? "sm:col-span-2" : ""}><span className="label">{label}</span>{children}</label>;
export const Stat = ({ label, value, warn }: { label: string; value: number; warn?: boolean }) =>
  <div className="card"><div className={`text-2xl font-semibold ${warn && value ? "text-red-600" : ""}`}>{value}</div><div className="label">{label}</div></div>;
export const Bar = ({ label, value, max, note }: { label: string; value: number; max: number; note: string }) =>
  <div className="mb-2"><div className="flex justify-between text-sm"><span>{label}</span><span className="text-neutral-500">{note}</span></div>
    <div className="h-2 rounded bg-neutral-200 dark:bg-neutral-800"><div className="h-2 rounded bg-neutral-900 dark:bg-brand" style={{ width: `${max ? (100 * value) / max : 0}%` }} /></div></div>;
