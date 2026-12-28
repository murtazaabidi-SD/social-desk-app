"use client";
import { FormEvent, useEffect, useState } from "react";
import { type CardFile, downloadUrl, isImage, useCardFiles } from "@/lib/files";
import { supabase } from "@/lib/supabase";
import { BoardList, canEditCard, canMove, Client, fmtDate, isAdmin, isManager, isOverdue, LABELS, PRIORITIES, PRIORITY_STYLE, Profile, ROLES, Task } from "@/lib/types";
import { Avatar, Checklist, Comments, Linked, Links } from "./CardActivity";
import { useMe } from "./Shell";
import { Field, Modal } from "./ui";

type Props = { task?: Task; clientId?: string; listId?: string; clients: Client[]; people: Profile[]; lists: BoardList[]; onClose: () => void; onSaved: () => void };
const outline = (client: string) => `Client: ${client}\nProject title: \nDuration: \nListing link: \nManuscript / source files: \nLogo or headshot: \nCover design: \nNotes: `;

/** A new card asks for its name and board, then opens as the full card. */
export default function TaskForm({ task, ...rest }: Props) {
  const [created, setCreated] = useState<Task>(), card = task ?? created;
  return card ? <CardWindow key={card.id} task={card} {...rest} /> : <NewCard {...rest} onCreated={setCreated} />;
}

function NewCard({ clientId, listId, clients, lists, onClose, onSaved, onCreated }: Omit<Props, "task"> & { onCreated: (t: Task) => void }) {
  const [client, setClient] = useState(clientId ?? ""), [error, setError] = useState(""), [busy, setBusy] = useState(false), board = lists.filter((l) => l.client_id === client);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    const { data, error } = await supabase.from("tasks").insert({ title: String(f.get("title")).trim(), client_id: client, list_id: f.get("list_id") } as any).select("*").single();
    if (error) { setError(error.message); setBusy(false); return; }
    onSaved(); onCreated(data as Task);
  }
  return (
    <Modal title="New card" onClose={onClose}><form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Field label="Card name" wide><input autoFocus className="input" name="title" required maxLength={200} placeholder="e.g. Client name - Project" /></Field>
      <Field label="Client board"><select className="input" required value={client} onChange={(e) => setClient(e.target.value)}><option value="">Choose a client</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="List"><select key={client} className="input" name="list_id" required defaultValue={listId ?? board[0]?.id}>{board.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
      <p className="label sm:col-span-2">Next, you can add the picture, details, files and labels.</p>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <button className="btn-primary sm:col-span-2" disabled={busy}>{busy ? "Creating" : "Create card"}</button></form></Modal>
  );
}

/** Everything saves as soon as it is changed; only the description has its own Save button. */
function CardWindow({ task, clients, people, lists, onClose, onSaved }: Props & { task: Task }) {
  const me = useMe(), manager = isManager(me), admin = isAdmin(me);
  const [card, setCard] = useState(task), [panel, setPanel] = useState(""), [error, setError] = useState(""), [title, setTitle] = useState(task.title), [draft, setDraft] = useState<string | null>(null), [team, setTeam] = useState<string[]>([]);
  const edit = canEditCard(me), move = canMove(me, card), attach = me.role !== "viewer", store = useCardFiles(card.id), images = store.files.filter((f) => isImage(f.name)), cover = store.files.find((f) => f.name === card.cover);
  const client = clients.find((c) => c.id === card.client_id), board = lists.filter((l) => l.client_id === card.client_id), assignee = people.find((p) => p.id === card.assignee_id);
  useEffect(() => { supabase.from("client_members").select("user_id").eq("client_id", card.client_id).then(({ data }) => setTeam((data ?? []).map((x) => x.user_id))); }, [card.client_id, card.assignee_id]);
  const close = () => { if (draft === null || draft === (card.description ?? "") || confirm("Close without saving the description?")) onClose(); };

  async function save(change: Partial<Task>) {
    setError("");
    const { data, error } = await supabase.from("tasks").update(change as any).eq("id", card.id).select("*").single();
    if (error) { setError(error.message); return false; }
    setCard(data as Task); onSaved(); return true;
  }
  async function saveTitle() {
    const next = title.trim();
    if (!next) setTitle(card.title); else if (next !== card.title && !(await save({ title: next }))) setTitle(card.title);
  }
  function saveDate(key: "start_date" | "deadline", value: string) {
    const next = { start_date: card.start_date, deadline: card.deadline, [key]: value || null };
    if (next.start_date && next.deadline && next.deadline < next.start_date) { setError("The deadline cannot be before the start date."); return; }
    save({ [key]: value || null });
  }
  /** The first picture added to a card without a cover becomes the cover. */
  async function add(input: HTMLInputElement, asCover = false) {
    const done = await store.upload([...(input.files ?? [])]), picture = done.find(isImage);
    input.value = "";
    if (picture && edit && (asCover || !card.cover)) await save({ cover: picture });
    if (asCover && picture) setPanel("");
  }
  async function removeFile(f: CardFile) {
    if (!confirm(`Permanently delete ${f.name}?`)) return;
    if ((await store.remove(f.name)) && f.name === card.cover && edit) await save({ cover: null });
  }
  async function removeCard() {
    if (!confirm("Permanently delete this card with its links, checklist, comments and files?")) return;
    const { error } = await supabase.from("tasks").delete().eq("id", card.id);
    if (error) { setError(error.message); return; }
    if (store.files.length) await supabase.storage.from("task-files").remove(store.files.map((x) => `${card.id}/${x.name}`));
    onSaved(); onClose();
  }
  const tab = (id: string, label: string, allowed: boolean) => allowed && <button className={panel === id ? "btn-primary !px-3 !font-semibold" : "btn"} aria-expanded={panel === id} onClick={() => setPanel(panel === id ? "" : id)}>{label}</button>;
  const box = "rounded-lg border border-neutral-300 bg-neutral-50 p-3 dark:border-neutral-700 dark:bg-neutral-800/60", dark = "rounded-lg bg-black/70 px-3 py-1.5 text-sm font-semibold text-white hover:bg-black";
  return (
    <div className="fixed inset-0 z-20 flex items-start justify-center overflow-y-auto bg-black/60 p-2 text-sm text-black sm:p-6 dark:text-white" role="dialog" aria-modal="true" aria-label={card.title}
      onKeyDown={(e) => { if (e.key === "Escape" && !(e.target as HTMLElement).matches("input, textarea, select")) close(); }}>
      <div className="w-full max-w-5xl overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
        <header className={`relative ${cover ? "bg-neutral-950" : "h-14 bg-black"}`}>
          {cover && <a href={cover.url} target="_blank" rel="noopener noreferrer" aria-label="Open the full picture"><img src={cover.url} alt={`Cover picture: ${cover.name}`} className="mx-auto h-56 w-full object-contain" /></a>}
          <div className="absolute inset-x-3 top-3 flex items-center gap-2">
            <select aria-label="List" className="max-w-[45%] rounded-lg bg-brand px-3 py-1.5 text-sm font-bold text-black disabled:opacity-100" disabled={!move} value={card.list_id ?? ""} onChange={(e) => save({ list_id: e.target.value })}>{board.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <span className="flex-1" />{edit && <button className={dark} aria-expanded={panel === "cover"} onClick={() => setPanel(panel === "cover" ? "" : "cover")}>Cover</button>}
            {manager && <button className={dark} onClick={removeCard}>Delete</button>}<button autoFocus className={dark} onClick={close}>Close</button></div>
        </header>
        <div className="grid md:grid-cols-[1.35fr_1fr]">
          <div className="min-w-0 space-y-5 p-4 sm:p-5">
            {edit ? <input className="w-full rounded-lg border border-transparent bg-transparent px-1 text-2xl font-extrabold hover:border-neutral-300 dark:hover:border-neutral-700" aria-label="Card name" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
              : <h2 className="text-2xl font-extrabold break-words">{card.title}</h2>}
            <div className="flex flex-wrap gap-2">{tab("labels", "Labels", edit)}{tab("dates", "Dates", edit)}{tab("checklist", "Checklist", move)}{tab("members", "Members", true)}{tab("links", "Links", move)}{tab("priority", "Priority", edit)}</div>
            {(error || store.error) && <p role="alert" className="text-red-600">{error || store.error}</p>}
            {panel === "cover" && <div className={box}><p className="mb-2 font-semibold">Cover picture</p><p className="label">Any size works. The whole picture is shown.</p>
              <div className="flex flex-wrap gap-2">{images.map((f) => <button key={f.name} aria-label={`Use ${f.name} as cover`} aria-pressed={f.name === card.cover} className={`rounded-lg border-2 bg-neutral-950 ${f.name === card.cover ? "border-brand" : "border-transparent"}`} onClick={() => save({ cover: f.name })}><img src={f.url} alt="" className="h-16 w-24 object-contain" /></button>)}</div>
              <div className="mt-2 flex gap-2"><label className="btn-primary cursor-pointer focus-within:outline-2">{store.busy ? "Uploading" : "Upload a picture"}<input type="file" aria-label="Upload a cover picture" accept="image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp" className="sr-only" disabled={store.busy} onChange={(e) => add(e.target, true)} /></label>
                {card.cover && <button className="btn" onClick={() => save({ cover: null })}>Remove cover</button>}</div></div>}
            {panel === "labels" && <div className={`${box} flex flex-wrap gap-1.5`}>{Object.entries(LABELS).map(([l, color]) => { const on = card.labels.includes(l); return <button key={l} aria-pressed={on} className={`rounded px-2.5 py-1 text-xs font-semibold ${on ? color : "border border-neutral-300 dark:border-neutral-600"}`}
              onClick={() => save({ labels: on ? card.labels.filter((x) => x !== l) : [...card.labels, l] })}>{l}</button>; })}</div>}
            {panel === "dates" && <div className={`${box} grid gap-3 sm:grid-cols-2`}><Field label="Start date"><input key={"s" + card.start_date} className="input" type="date" name="start_date" defaultValue={card.start_date ?? ""} onBlur={(e) => { if (e.target.value !== (card.start_date ?? "")) saveDate("start_date", e.target.value); }} /></Field>
              <Field label="Deadline"><input key={"d" + card.deadline} className="input" type="date" name="deadline" defaultValue={card.deadline ?? ""} onBlur={(e) => { if (e.target.value !== (card.deadline ?? "")) saveDate("deadline", e.target.value); }} /></Field></div>}
            {panel === "priority" && <div className={`${box} flex flex-wrap gap-2`}>{PRIORITIES.map((p) => <button key={p} aria-pressed={card.priority === p} className={`rounded px-3 py-1 font-semibold capitalize ${card.priority === p ? PRIORITY_STYLE[p] : "border border-neutral-300 dark:border-neutral-600"}`} onClick={() => save({ priority: p })}>{p}</button>)}</div>}
            {panel === "members" && <div className={box}><Field label={admin ? "Assigned to" : "Assigned to (set by an administrator)"}><select className="input" name="assignee_id" disabled={!admin} value={card.assignee_id ?? ""} onChange={(e) => save({ assignee_id: e.target.value || null })}>
              <option value="">Unassigned</option>{people.filter((p) => (p.active && p.role !== "viewer") || p.id === card.assignee_id).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select></Field>
              <p className="label mt-3">Team on this client</p>{people.filter((p) => team.includes(p.id)).map((p) => <p key={p.id} className="flex items-center gap-2 py-1"><Avatar name={p.full_name} />{p.full_name}<span className="text-xs text-neutral-500">{ROLES[p.role]}</span></p>)}{!team.length && <p>Nobody yet.</p>}</div>}

            <section aria-label="Details" className="flex flex-wrap gap-x-6 gap-y-3">
              {card.labels.length > 0 && <div><span className="label">Labels</span><span className="flex flex-wrap gap-1">{card.labels.map((l) => <span key={l} className={`rounded px-2 py-1 text-xs font-semibold ${LABELS[l] ?? "bg-neutral-300 text-black"}`}>{l}</span>)}</span></div>}
              <div><span className="label">Client</span>{manager ? <select aria-label="Client board" className="input !w-auto !py-1 font-semibold" value={card.client_id} onChange={(e) => save({ client_id: e.target.value })}>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select> : <b>{client?.name}</b>}</div>
              <div><span className="label">Assigned to</span>{assignee?.full_name ?? "Unassigned"}</div>
              <div><span className="label">Priority</span><span className={`rounded px-2 py-0.5 text-xs font-semibold capitalize ${PRIORITY_STYLE[card.priority]}`}>{card.priority}</span></div>
              {(card.start_date || card.deadline) && <div><span className="label">Dates</span>{card.start_date && fmtDate(card.start_date)}{card.start_date && card.deadline && " to "}{card.deadline && <span className={isOverdue(card) ? "font-semibold text-red-600" : ""}>{card.start_date ? "" : "Due "}{fmtDate(card.deadline)}{isOverdue(card) && ", overdue"}</span>}</div>}
            </section>

            <section aria-label="Description"><div className="mb-2 flex items-center justify-between"><h3 className="font-bold">Description</h3>{edit && draft === null && card.description && <button className="btn !py-1" onClick={() => setDraft(card.description!)}>Edit</button>}</div>
              {draft !== null ? <><textarea autoFocus className="input" rows={10} aria-label="Description text" value={draft} onChange={(e) => setDraft(e.target.value)} />
                <div className="mt-2 flex gap-2"><button className="btn-primary" onClick={async () => { if (await save({ description: draft.trim() || null })) setDraft(null); }}>Save</button><button className="btn" onClick={() => setDraft(null)}>Cancel</button></div></>
                : card.description ? <p className="leading-7 break-words whitespace-pre-wrap"><Linked text={card.description} /></p>
                : edit ? <button className={`${box} block w-full text-left text-neutral-600 dark:text-neutral-300`} onClick={() => setDraft(outline(client?.name ?? ""))}>Add project details, so anyone new can pick this up</button> : <p className="label">No details yet.</p>}</section>

            <section aria-label="Attachments"><div className="mb-2 flex items-center justify-between"><h3 className="font-bold">Attachments</h3>
              {attach && <label className="btn cursor-pointer !py-1 focus-within:outline-2">{store.busy ? "Uploading" : "Add"}<input type="file" multiple aria-label="Add attachments" className="sr-only" disabled={store.busy} onChange={(e) => add(e.target)} /></label>}</div>
              {store.files.map((f) => <div key={f.name} className="flex items-center gap-3 py-1.5"><a href={f.url} target="_blank" rel="noopener noreferrer" tabIndex={-1} aria-hidden="true" className="grid h-12 w-16 shrink-0 place-items-center overflow-hidden rounded bg-neutral-200 text-xs font-bold uppercase dark:bg-neutral-800">
                {isImage(f.name) ? <img src={f.url} alt="" className="size-full object-cover" /> : (/\.(\w{1,5})$/.exec(f.name)?.[1] ?? "File")}</a>
                <div className="min-w-0 flex-1"><a href={f.url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold hover:underline">{f.name}</a>
                  <span className="text-xs text-neutral-500">{f.created_at && `Added ${new Date(f.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`}{f.name === card.cover && " · Cover"}</span>
                  <span className="flex flex-wrap gap-x-3 text-xs"><a className="underline" href={downloadUrl(f)}>Download</a>{edit && isImage(f.name) && f.name !== card.cover && <button className="underline" onClick={() => save({ cover: f.name })}>Make cover</button>}
                    {move && <button className="text-red-600 underline" aria-label={`Delete ${f.name}`} onClick={() => removeFile(f)}>Delete</button>}</span></div></div>)}
              {!store.files.length && <p className="label">No files yet.</p>}</section>
            <Links taskId={card.id} mayEdit={move} show={panel === "links"} />
            <Checklist taskId={card.id} mayEdit={move} show={panel === "checklist"} onChange={onSaved} />
          </div>
          <div className="min-w-0 border-t border-neutral-200 bg-neutral-100 p-4 sm:p-5 md:border-t-0 md:border-l dark:border-neutral-800 dark:bg-neutral-950/50"><Comments task={card} people={people} team={team} /></div>
        </div>
      </div>
    </div>
  );
}
