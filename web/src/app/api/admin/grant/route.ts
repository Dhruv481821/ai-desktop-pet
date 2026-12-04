import { NextResponse } from "next/server";
import { isAuthorizedAdmin } from "@/lib/adminAuth";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await isAuthorizedAdmin(user.email))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    grantType?: "pet" | "vip_monthly" | "vip_yearly";
    petId?: string;
  };

  const targetEmail = body.email?.trim().toLowerCase();
  if (!targetEmail) {
    return NextResponse.json(
      { error: "Target user email is required." },
      { status: 400 }
    );
  }

  const { data: usersPage, error: usersErr } =
    await admin.auth.admin.listUsers({ perPage: 200 });
  if (usersErr) {
    return NextResponse.json({ error: usersErr.message }, { status: 500 });
  }

  const targetUser = usersPage.users.find(
    (u) => u.email?.toLowerCase() === targetEmail
  );
  if (!targetUser) {
    return NextResponse.json(
      { error: `No account found for ${targetEmail}.` },
      { status: 404 }
    );
  }

  if (body.grantType === "vip_monthly" || body.grantType === "vip_yearly") {
    const days = body.grantType === "vip_yearly" ? 365 : 30;
    const periodEnd = new Date(
      Date.now() + days * 24 * 60 * 60 * 1000
    ).toISOString();

    const { error } = await admin.from("subscriptions").upsert(
      {
        user_id: targetUser.id,
        plan: body.grantType,
        status: "active",
        current_period_end: periodEnd,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" }
    );
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      message: `Granted ${body.grantType} to ${targetEmail}`,
    });
  }

  const petId = body.petId?.trim();
  if (!petId) {
    return NextResponse.json({ error: "petId is required." }, { status: 400 });
  }

  const { error } = await admin.from("user_unlocked_pets").upsert(
    {
      user_id: targetUser.id,
      pet_id: petId,
      unlock_source: "promo",
      payment_ref: `ADMIN_GIFT_BY_${user.email}`,
    },
    { onConflict: "user_id,pet_id" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    message: `Granted pet "${petId}" to ${targetEmail}`,
  });
}
