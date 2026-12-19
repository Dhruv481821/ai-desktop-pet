import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const VALID_CATEGORIES = new Set([
  "feature",
  "bug",
  "animal_idea",
  "general",
]);

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`fb-post:${ip}`, 5, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many feedback submissions. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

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

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Server storage is not configured yet." },
      { status: 503 }
    );
  }

  const { error } = await admin.from("user_feedback").insert({
    user_id: null,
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
    message: "Thank you! Your feedback was received by the FoxPet AI team.",
  });
}
