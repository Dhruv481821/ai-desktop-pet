import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { searchPublicUsers } from "@/lib/userIndexCache";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ users: [] });
  }

  let currentUserId: string | undefined;
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase.auth.getUser();
    currentUserId = data.user?.id;
  }

  const users = await searchPublicUsers(admin, q, currentUserId, 12);
  return NextResponse.json(
    { users },
    {
      headers: {
        "Cache-Control": "private, max-age=10",
      },
    }
  );
}
