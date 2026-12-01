import { NextResponse } from "next/server";
import { isSupabaseServerConfigured } from "@/lib/supabase/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "foxdesk-ai",
    supabaseConfigured: isSupabaseServerConfigured(),
    timestamp: new Date().toISOString(),
  });
}
