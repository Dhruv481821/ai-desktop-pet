import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const SOCIAL_BUCKET = "social";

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
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (file.size > 5 * 1024 * 1024) {
    return NextResponse.json(
      { error: "File must be under 5 MB." },
      { status: 400 }
    );
  }

  await admin.storage.createBucket(SOCIAL_BUCKET, { public: true }).catch(() => null);
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 60);
  const path = `feed-media/${user.id}/${Date.now()}-${safeName}`;
  const buf = Buffer.from(await file.arrayBuffer());

  const { error } = await admin.storage.from(SOCIAL_BUCKET).upload(path, buf, {
    contentType: file.type || "application/octet-stream",
    cacheControl: "31536000",
    upsert: true,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const { data: signed } = await admin.storage
    .from(SOCIAL_BUCKET)
    .createSignedUrl(path, 60 * 60 * 24 * 365);

  return NextResponse.json({
    ok: true,
    url: signed?.signedUrl ?? "",
    name: file.name,
    type: file.type,
  });
}
