import { NextResponse } from "next/server";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { findUserByHandleFresh, invalidateUserCache } from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "apply" | "claim";
    referrerHandle?: string;
    petId?: string;
  };

  const meta = user.user_metadata ?? {};

  if (body.action === "claim") {
    const count =
      typeof meta.referral_count === "number" ? meta.referral_count : 0;
    const alreadyClaimed = Boolean(meta.referral_reward_claimed);
    if (alreadyClaimed) {
      return NextResponse.json(
        { error: "Referral reward already claimed." },
        { status: 400 }
      );
    }
    if (count < 3) {
      return NextResponse.json(
        { error: `Invite ${3 - count} more friend(s) to unlock a Normal Pet.` },
        { status: 400 }
      );
    }

    const petId = (body.petId ?? "").trim();
    const validNormal = FALLBACK_PET_CATALOG.find(
      (p) => p.id === petId && p.rarity === "normal"
    );
    if (!validNormal) {
      return NextResponse.json(
        { error: "Please select a valid Normal rarity pet." },
        { status: 400 }
      );
    }

    const { error: unlockErr } = await admin
      .from("user_unlocked_pets")
      .upsert(
        { user_id: user.id, pet_id: validNormal.id, unlock_source: "referral" },
        { onConflict: "user_id,pet_id" }
      );

    if (unlockErr) {
      return NextResponse.json({ error: unlockErr.message }, { status: 500 });
    }

    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        referral_reward_claimed: true,
      },
    });
    await supabase.auth.refreshSession().catch(() => null);

    return NextResponse.json({
      ok: true,
      unlockedPetId: validNormal.id,
      unlockedPetName: validNormal.name,
    });
  }

  // Only brand-new users (signed up within the last 15 minutes) can count as a referral
  const createdMs = user.created_at ? new Date(user.created_at).getTime() : 0;
  const accountAgeMs = createdMs ? Date.now() - createdMs : Number.MAX_SAFE_INTEGER;
  if (accountAgeMs > 15 * 60 * 1000) {
    return NextResponse.json(
      {
        error:
          "Existing users do not count toward referral invites. Only new users signing up via your invite link count!",
      },
      { status: 400 }
    );
  }

  // Apply referral code from a friend
  if (typeof meta.referred_by === "string" && meta.referred_by) {
    return NextResponse.json(
      { error: "You already applied a referral code." },
      { status: 400 }
    );
  }

  const targetHandle = (body.referrerHandle ?? "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
  if (!targetHandle) {
    return NextResponse.json(
      { error: "Invalid invite link." },
      { status: 400 }
    );
  }

  const myHandle =
    typeof meta.username === "string" ? meta.username.trim().toLowerCase() : "";
  if (myHandle && myHandle === targetHandle) {
    return NextResponse.json(
      { error: "You cannot refer yourself." },
      { status: 400 }
    );
  }

  const referrer = await findUserByHandleFresh(admin, targetHandle);
  if (!referrer || referrer.id === user.id) {
    return NextResponse.json(
      { error: `No user found with @${targetHandle}.` },
      { status: 404 }
    );
  }

  const refMeta = referrer.user_metadata ?? {};
  const nextCount =
    (typeof refMeta.referral_count === "number" ? refMeta.referral_count : 0) +
    1;

  await Promise.all([
    admin.auth.admin.updateUserById(referrer.id, {
      user_metadata: { ...refMeta, referral_count: nextCount },
    }),
    admin.auth.admin.updateUserById(user.id, {
      user_metadata: { ...meta, referred_by: targetHandle },
    }),
  ]);
  invalidateUserCache();
  await supabase.auth.refreshSession().catch(() => null);

  return NextResponse.json({
    ok: true,
    referredBy: targetHandle,
  });
}
