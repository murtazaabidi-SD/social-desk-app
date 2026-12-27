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
  priority: (typeof PRIORITIES)[number]; status: Status; start_date: string | null; deadline: string | null; completed_at: string | null };
export const isManager = (p: Profile) => p.role === "admin" || p.role === "senior_exec";
export const today = (plus = 0) => { const d = new Date(); d.setDate(d.getDate() + plus);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const isOverdue = (t: Task) => !!t.deadline && t.status !== "completed" && t.deadline < today();
