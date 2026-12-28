"use client";
import { useState } from "react";

const PLATFORMS = ["Facebook", "Instagram", "LinkedIn", "YouTube", "Pinterest", "TikTok", "X (Twitter)", "Snapchat", "Threads", "WhatsApp", "Telegram", "Google Business Profile"];

/** Multiple choice; saved as comma-separated text in the hidden "platforms" field. */
export default function PlatformPicker({ value }: { value?: string | null }) {
  const saved = (value ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  const known = (s: string) => PLATFORMS.find((p) => p.toLowerCase() === s.toLowerCase());
  const [chosen, setChosen] = useState<string[]>(saved.map(known).filter((x): x is string => !!x));
  const [other, setOther] = useState(saved.filter((s) => !known(s)).join(", "));
  const all = [...PLATFORMS.filter((p) => chosen.includes(p)), ...other.split(",").map((x) => x.trim()).filter(Boolean)];
  return (
    <fieldset className="sm:col-span-2"><legend className="label">Social media platforms (choose all that apply)</legend>
      <input type="hidden" name="platforms" value={all.join(", ")} />
      <div className="mb-2 flex flex-wrap gap-2">{PLATFORMS.map((p) => { const on = chosen.includes(p); return (
        <label key={p} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm focus-within:outline-2 ${on ? "border-brand bg-brand font-semibold text-black" : "border-neutral-300 dark:border-neutral-700"}`}>
          <input type="checkbox" className="sr-only" checked={on} onChange={() => setChosen(on ? chosen.filter((x) => x !== p) : [...chosen, p])} />{p}</label>); })}</div>
      <input className="input" aria-label="Other platforms" placeholder="Other platforms, separated by commas" value={other} onChange={(e) => setOther(e.target.value)} />
    </fieldset>
  );
}
