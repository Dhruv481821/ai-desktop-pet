import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const VALID_CATEGORIES = new Set([
  "feature",
  "bug",
  "animal_idea",
  "general",
]);

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    email?: string;
    category?: string;
    message?: string;
  };

  const name = (body.name ?? "").trim();
  const email = (body.email ?? "").trim() || null;
  const category = (body.category ?? "general").trim();
  const message = (body.message ?? "").trim();

  if (name.length < 2 || message.length < 5) {
    return NextResponse.json(
      { error: "Please enter your name and at least a short message." },
      { status: 400 }
    );
  }

  if (!VALID_CATEGORIES.has(category)) {
    return NextResponse.json(
      { error: "Invalid feedback category." },
      { status: 400 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  let userId: string | null = null;
  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }

  if (!admin) {
    return NextResponse.json(
      { error: "Server storage is not configured yet." },
      { status: 503 }
    );
  }

  const { error } = await admin.from("user_feedback").insert({
    user_id: userId,
    name: name.slice(0, 80),
    email: email ? email.slice(0, 120) : null,
    category,
    message: message.slice(0, 2000),
  });

  if (error) {
    return NextResponse.json(
      {
        error:
          "Could not save feedback yet. Make sure migrations_v3.sql has been run in Supabase.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: "Thank you! Your feedback was sent to the FoxPet AI team.",
  });
}
