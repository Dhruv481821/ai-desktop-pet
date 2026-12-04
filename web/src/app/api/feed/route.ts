import { NextResponse } from "next/server";
import { sanitizeHandle } from "@/lib/socialStore";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const SOCIAL_BUCKET = "social";
const FEED_PATH = "feed/moments.json";

export interface MomentReply {
  id: string;
  handle: string;
  text: string;
  createdAt: string;
}

export interface MomentItem {
  id: string;
  userId: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  petName: string;
  petImage: string;
  level: number;
  text: string;
  likes: string[];
  replies: MomentReply[];
  createdAt: string;
}

async function readMoments(): Promise<MomentItem[]> {
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data, error } = await admin.storage
    .from(SOCIAL_BUCKET)
    .download(FEED_PATH);
  if (error || !data) return [];
  try {
    const parsed = JSON.parse(await data.text()) as { moments?: MomentItem[] };
    return Array.isArray(parsed.moments) ? parsed.moments : [];
  } catch {
    return [];
  }
}

async function writeMoments(moments: MomentItem[]): Promise<void> {
  const admin = createSupabaseAdminClient();
  if (!admin) return;
  await admin.storage.createBucket(SOCIAL_BUCKET, { public: false }).catch(() => null);
  const buf = Buffer.from(JSON.stringify({ moments: moments.slice(0, 100) }), "utf-8");
  await admin.storage.from(SOCIAL_BUCKET).upload(FEED_PATH, buf, {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
}

export async function GET() {
  const moments = await readMoments();
  return NextResponse.json({ ok: true, moments });
}

export async function POST(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to post." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    text?: string;
    petName?: string;
    petImage?: string;
    level?: number;
  };
  const text = (body.text ?? "").trim().slice(0, 280);
  if (!text) {
    return NextResponse.json({ error: "Moment text is empty." }, { status: 400 });
  }

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const handle = sanitizeHandle(
    typeof meta.username === "string" && meta.username.trim()
      ? meta.username
      : user.email?.split("@")[0] ?? "foxpetuser"
  );
  const name =
    typeof meta.display_name === "string" && meta.display_name.trim()
      ? meta.display_name.trim()
      : `@${handle}`;
  const avatarUrl =
    typeof meta.avatar_url === "string" && meta.avatar_url
      ? meta.avatar_url
      : null;

  const moment: MomentItem = {
    id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId: user.id,
    handle,
    name,
    avatarUrl,
    petName: (body.petName || "Bandana Fox").slice(0, 40),
    petImage: body.petImage || "/assets/fox.png",
    level: typeof body.level === "number" ? body.level : 1,
    text,
    likes: [],
    replies: [],
    createdAt: new Date().toISOString(),
  };

  const existing = await readMoments();
  const next = [moment, ...existing].slice(0, 100);
  await writeMoments(next);

  return NextResponse.json({ ok: true, moment, moments: next });
}

export async function PATCH(req: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Unavailable" }, { status: 503 });
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    momentId?: string;
    action?: "like" | "reply";
    replyText?: string;
  };

  const existing = await readMoments();
  const handle = sanitizeHandle(
    typeof user.user_metadata?.username === "string" &&
      user.user_metadata.username.trim()
      ? user.user_metadata.username
      : user.email?.split("@")[0] ?? "foxpetuser"
  );

  const next = existing.map((m) => {
    if (m.id !== body.momentId) return m;
    if (body.action === "like") {
      const hasLiked = m.likes.includes(user.id);
      return {
        ...m,
        likes: hasLiked
          ? m.likes.filter((id) => id !== user.id)
          : [...m.likes, user.id],
      };
    }
    if (body.action === "reply") {
      const rt = (body.replyText ?? "").trim().slice(0, 200);
      if (!rt) return m;
      return {
        ...m,
        replies: [
          ...m.replies,
          {
            id: `r-${Date.now()}`,
            handle,
            text: rt,
            createdAt: new Date().toISOString(),
          },
        ].slice(-30),
      };
    }
    return m;
  });

  await writeMoments(next);
  return NextResponse.json({ ok: true, moments: next });
}
