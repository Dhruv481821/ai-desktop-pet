import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getUserIndex } from "@/lib/userIndexCache";

function todayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayDateStr(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

export async function GET() {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ leaderboard: [] });
  }

  const userIndex = await getUserIndex(admin);
  const rows = userIndex.users
    .map((u) => {
      const m = u.user_metadata ?? {};
      const streak = typeof m.focus_streak === "number" ? m.focus_streak : 0;
      const name =
        (typeof m.display_name === "string" && m.display_name.trim()) ||
        "FoxPet Explorer";
      const handle =
        typeof m.username === "string" && m.username.trim()
          ? m.username.trim()
          : "foxpetuser";
      const activePet =
        typeof m.active_pet_id === "string" ? m.active_pet_id : "fox";
      return { name, handle, streak, activePet };
    })
    .sort((a, b) => b.streak - a.streak)
    .slice(0, 10);

  return NextResponse.json({ leaderboard: rows });
}

export async function POST() {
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

  const meta = user.user_metadata ?? {};
  const today = todayDateStr();
  const yesterday = yesterdayDateStr();
  const last =
    typeof meta.focus_last_checkin === "string" ? meta.focus_last_checkin : "";
  const prevStreak =
    typeof meta.focus_streak === "number" ? meta.focus_streak : 0;

  if (last === today) {
    return NextResponse.json({
      ok: true,
      streak: prevStreak,
      lastCheckin: today,
      alreadyCheckedIn: true,
    });
  }

  const nextStreak = last === yesterday ? prevStreak + 1 : 1;

  const { error } = await admin.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...meta,
      focus_streak: nextStreak,
      focus_last_checkin: today,
    },
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await supabase.auth.refreshSession().catch(() => null);

  return NextResponse.json({
    ok: true,
    streak: nextStreak,
    lastCheckin: today,
    alreadyCheckedIn: false,
  });
}
