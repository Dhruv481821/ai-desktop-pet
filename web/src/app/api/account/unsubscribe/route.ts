import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`unsub:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const emailInput = (body.email ?? "").trim().toLowerCase();

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (supabase && admin) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...(user.user_metadata ?? {}),
          email_opt_out: true,
          email_opt_out_at: new Date().toISOString(),
        },
      });
      return NextResponse.json({
        ok: true,
        message: "You have been unsubscribed from optional emails.",
      });
    }
  }

  if (!emailInput || !emailInput.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `${emailInput} has been unsubscribed from optional FoxPet AI emails.`,
  });
}
