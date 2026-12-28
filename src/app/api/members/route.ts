import { createClient } from "@supabase/supabase-js";
import { ROLES } from "@/lib/types";

// Runs on the server only. SUPABASE_SECRET_KEY must never have the NEXT_PUBLIC_ prefix.
export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, secret = process.env.SUPABASE_SECRET_KEY;
  const fail = (error: string, status: number) => Response.json({ error }, { status });
  if (!url || !secret) return fail("Adding members is not set up yet: SUPABASE_SECRET_KEY is missing in Netlify's environment variables.", 500);
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return fail("Please sign in.", 401);
  const { data: caller } = await admin.auth.getUser(token);
  if (!caller.user) return fail("Please sign in again.", 401);
  const { data: me }: { data: any } = await admin.from("profiles").select("role, active").eq("id", caller.user.id).single();
  if (me?.role !== "admin" || !me.active) return fail("Only an administrator can add members.", 403);

  const body: any = await request.json().catch(() => ({}));
  const { full_name, email, password, role } = body;
  if (!full_name || !email || String(password ?? "").length < 8 || !Object.keys(ROLES).includes(role))
    return fail("Enter a name, email, role and a password of at least 8 characters.", 400);

  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name } });
  if (error || !data.user) return fail(error?.message ?? "Could not create the account.", 400);
  const changes: any = { role, active: true, full_name };
  const updated = await admin.from("profiles").update(changes).eq("id", data.user.id);
  if (updated.error) {
    await admin.auth.admin.deleteUser(data.user.id);
    return fail(updated.error.message, 500);
  }
  return Response.json({ ok: true });
}
