import { NextResponse } from "next/server";
import {
  getBlockedIds,
  sanitizeHandle,
  toggleBlockUser,
} from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  findUserByHandleFresh,
  getUserIndex,
  toPublicUserCard,
} from "@/lib/userIndexCache";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();
  if (!supabase || !admin) {
    return NextResponse.json({ blocked: [] });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [blockedIds, userIndex] = await Promise.all([
    getBlockedIds(user.id),
    getUserIndex(admin),
  ]);

  const blocked = blockedIds
    .map((id) => {
      const u = userIndex.byId.get(id);
      if (!u) return null;
      const c = toPublicUserCard(u);
      return {
        id: c.id,
        handle: c.handle,
        name: c.name,
        avatarUrl: c.avatarUrl,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return NextResponse.json({ ok: true, blocked });
}

export async function POST(req: Request) {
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

  const body = (await req.json().catch(() => ({}))) as {
    targetHandle?: string;
    action?: "block" | "unblock";
  };

  const targetHandle = sanitizeHandle(body.targetHandle ?? "");
  const action = body.action === "unblock" ? "unblock" : "block";
  const targetUser = await findUserByHandleFresh(admin, targetHandle);

  if (!targetUser) {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (targetUser.id === user.id) {
    return NextResponse.json(
      { error: "You cannot block yourself." },
      { status: 400 }
    );
  }

  const nextIds = await toggleBlockUser(user.id, targetUser.id, action);
  return NextResponse.json({
    ok: true,
    isBlocked: nextIds.includes(targetUser.id),
  });
}
