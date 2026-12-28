export const ROLES = { admin: "Administrator", senior_exec: "Senior SMM Executive", exec: "SMM Executive",
  designer: "Graphic Designer", writer: "Content Writer", video_editor: "Video Editor", viewer: "Viewer" } as const;
export type Role = keyof typeof ROLES;
export const STATUSES = { todo: "To Do", in_progress: "In Progress", under_review: "Under Review",
  revision: "Revision Required", completed: "Completed", on_hold: "On Hold" } as const;
export type Status = keyof typeof STATUSES;
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Profile = { id: string; full_name: string; email: string; role: Role; active: boolean };
export type Client = { id: string; name: string; status: string; start_date: string | null; end_date: string | null;
  target_static: number; target_carousel: number; target_reel: number; target_story: number; [k: string]: any };
export type Task = { id: string; client_id: string; title: string; description: string | null; assignee_id: string | null;
  priority: (typeof PRIORITIES)[number]; status: Status; start_date: string | null; deadline: string | null; completed_at: string | null;
  list_id: string | null; position: number; labels: string[]; cover: string | null; created_at: string };
export type BoardList = { id: string; client_id: string; name: string; status: Status; position: number };
export type ChecklistItem = { id: string; task_id: string; body: string; done: boolean; created_at: string };
export const LABELS: Record<string, string> = { Static: "bg-sky-300 text-black", Carousel: "bg-violet-300 text-black", Reel: "bg-pink-300 text-black", Story: "bg-orange-300 text-black",
  Copywriting: "bg-lime-300 text-black", Design: "bg-teal-300 text-black", Video: "bg-indigo-300 text-black", Strategy: "bg-amber-300 text-black", Report: "bg-stone-300 text-black" };
export const PRIORITY_STYLE: Record<string, string> = { low: "bg-neutral-200 text-black", medium: "bg-sky-200 text-black", high: "bg-orange-300 text-black", urgent: "bg-red-700 text-white" };
export const fmtDate = (d: string) => new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
export const isManager = (p: Profile) => p.role === "admin" || p.role === "senior_exec";
export const isAdmin = (p: Profile) => p.role === "admin";
/** Managers, the person assigned, and the client's SMM Executives (who only see their own clients) may move a card. */
export const canMove = (p: Profile, t?: Task) => isManager(p) || p.role === "exec" || (!!t && t.assignee_id === p.id && p.role !== "viewer");
/** Details, labels, dates and cover: managers, and SMM Executives on their own clients. */
export const canEditCard = (p: Profile) => isManager(p) || p.role === "exec";
export const today = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const isOverdue = (t: Task) => !!t.deadline && t.status !== "completed" && t.deadline < today();
