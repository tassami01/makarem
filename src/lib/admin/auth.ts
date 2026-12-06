import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSessionClient } from "@/lib/supabase/session";

export type Staff = {
  userId: string;
  email: string | null;
  name: string;
  role: "owner" | "staff";
};

/**
 * Data access layer for the admin area: returns the signed-in staff member,
 * or redirects to the login page. Must be called inside a <Suspense> boundary.
 */
export async function requireStaff() {
  await connection();
  const supabase = await createSessionClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/admin/connexion");

  const { data: row } = await supabase
    .from("admin_users")
    .select("full_name, role")
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (!row) redirect("/admin/connexion?acces=refuse");

  const email = typeof claims.email === "string" ? claims.email : null;
  const staff: Staff = {
    userId: claims.sub,
    email,
    name: row.full_name || email || "Personnel",
    role: row.role,
  };
  return { staff, supabase };
}
