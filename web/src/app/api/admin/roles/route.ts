import { NextResponse } from "next/server";
import {
  getDelegatedAdmins,
  getHeadAdminEmail,
  isHeadAdminEmail,
} from "@/lib/adminAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Admin service unavailable." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !isHeadAdminEmail(user.email)) {
    return NextResponse.json(
      { error: "Only the Head Admin can manage admin access." },
      { status: 403 }
    );
  }

  const body = (await req.json()) as {
    action?: "add" | "remove";
    email?: string;
  };
  const targetEmail = (body.email ?? "").trim().toLowerCase();
  if (!targetEmail || !targetEmail.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const headEmail = getHeadAdminEmail();
  if (targetEmail === headEmail) {
    return NextResponse.json(
      { error: "Head Admin cannot be modified." },
      { status: 400 }
    );
  }

  const current = await getDelegatedAdmins();
  const next =
    body.action === "remove"
      ? current.filter((e) => e !== targetEmail)
      : Array.from(new Set([...current, targetEmail]));

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...(user.user_metadata ?? {}),
      delegated_admins: next,
    },
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, delegatedAdmins: next });
}
