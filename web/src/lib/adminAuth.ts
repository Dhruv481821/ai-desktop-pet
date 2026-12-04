import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const DEFAULT_HEAD_ADMIN = "sharmadhruv2403@gmail.com";

export function getHeadAdminEmail(): string {
  const raw = process.env.HEAD_ADMIN_EMAIL || process.env.ADMIN_EMAILS;
  if (raw && raw.trim()) {
    const first = raw
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .find(Boolean);
    if (first) return first;
  }
  return DEFAULT_HEAD_ADMIN;
}

export function isHeadAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === getHeadAdminEmail();
}

export function isAdminEmail(email?: string | null): boolean {
  return isHeadAdminEmail(email);
}

export async function getDelegatedAdmins(): Promise<string[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const headEmail = getHeadAdminEmail();
  try {
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const headUser = (data?.users ?? []).find(
      (u) => u.email?.trim().toLowerCase() === headEmail
    );
    const list = headUser?.user_metadata?.delegated_admins;
    if (!Array.isArray(list)) return [];
    return list
      .filter((e): e is string => typeof e === "string" && e.includes("@"))
      .map((e) => e.trim().toLowerCase());
  } catch {
    return [];
  }
}

export async function isAuthorizedAdmin(
  email?: string | null
): Promise<boolean> {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  if (normalized === getHeadAdminEmail()) return true;
  const delegated = await getDelegatedAdmins();
  return delegated.includes(normalized);
}
