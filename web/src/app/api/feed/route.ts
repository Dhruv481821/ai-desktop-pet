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

export interface MomentPoll {
  question: string;
  options: { text: string; votes: string[] }[];
}

export interface MomentEvent {
  title: string;
  date: string;
  location: string;
}

export interface MomentDoc {
  name: string;
  url: string;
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
  postType?: "moment" | "progress" | "celebration" | "event" | "poll";
  imageUrl?: string | null;
  doc?: MomentDoc | null;
  event?: MomentEvent | null;
  poll?: MomentPoll | null;
  celebrationTitle?: string | null;
  scheduledFor?: string | null;
  likes: string[];
  replies: MomentReply[];
  createdAt: string;
}

export async function readAllMoments(): Promise<MomentItem[]> {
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
  const buf = Buffer.from(JSON.stringify({ moments: moments.slice(0, 120) }), "utf-8");
  await admin.storage.from(SOCIAL_BUCKET).upload(FEED_PATH, buf, {
    contentType: "application/json",
    cacheControl: "0",
    upsert: true,
  });
}

function filterVisible(moments: MomentItem[], viewerId?: string): MomentItem[] {
  const now = Date.now();
  return moments.filter((m) => {
    if (!m.scheduledFor) return true;
    const schedMs = new Date(m.scheduledFor).getTime();
    if (Number.isNaN(schedMs) || schedMs <= now) return true;
    return Boolean(viewerId && m.userId === viewerId);
  });
}

export async function GET() {
  const supabase = await createSupabaseServerClient();
  const user = supabase
    ? await supabase.auth.getUser().then((r) => r.data.user ?? null).catch(() => null)
    : null;
  const moments = filterVisible(await readAllMoments(), user?.id);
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
    postType?: MomentItem["postType"];
    imageUrl?: string | null;
    doc?: MomentDoc | null;
    event?: MomentEvent | null;
    poll?: { question: string; options: string[] } | null;
    celebrationTitle?: string | null;
    scheduledFor?: string | null;
  };
  const text = (body.text ?? "").trim().slice(0, 500);
  if (!text && !body.imageUrl && !body.poll && !body.event && !body.doc) {
    return NextResponse.json({ error: "Post content is empty." }, { status: 400 });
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

  const pollObj: MomentPoll | null =
    body.poll && body.poll.question?.trim() && Array.isArray(body.poll.options)
      ? {
          question: body.poll.question.trim().slice(0, 140),
          options: body.poll.options
            .map((o) => o.trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 4)
            .map((o) => ({ text: o, votes: [] })),
        }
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
    postType: body.postType || "moment",
    imageUrl: body.imageUrl || null,
    doc: body.doc && body.doc.url ? body.doc : null,
    event: body.event && body.event.title ? body.event : null,
    poll: pollObj && pollObj.options.length >= 2 ? pollObj : null,
    celebrationTitle: body.celebrationTitle?.trim().slice(0, 80) || null,
    scheduledFor: body.scheduledFor || null,
    likes: [],
    replies: [],
    createdAt: new Date().toISOString(),
  };

  const existing = await readAllMoments();
  const next = [moment, ...existing].slice(0, 120);
  await writeMoments(next);

  return NextResponse.json({
    ok: true,
    moment,
    moments: filterVisible(next, user.id),
  });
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
    action?: "like" | "reply" | "vote";
    replyText?: string;
    optionIndex?: number;
  };

  const existing = await readAllMoments();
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
      // Deduplicate accidental double-submit from same handle within 5 seconds
      const last = m.replies[m.replies.length - 1];
      if (
        last &&
        last.handle === handle &&
        last.text === rt &&
        Date.now() - new Date(last.createdAt).getTime() < 5000
      ) {
        return m;
      }
      return {
        ...m,
        replies: [
          ...m.replies,
          {
            id: `r-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            handle,
            text: rt,
            createdAt: new Date().toISOString(),
          },
        ].slice(-30),
      };
    }
    if (body.action === "vote" && m.poll && typeof body.optionIndex === "number") {
      const idx = body.optionIndex;
      if (idx < 0 || idx >= m.poll.options.length) return m;
      return {
        ...m,
        poll: {
          ...m.poll,
          options: m.poll.options.map((opt, i) => {
            const cleanVotes = opt.votes.filter((id) => id !== user.id);
            return i === idx
              ? { ...opt, votes: [...cleanVotes, user.id] }
              : { ...opt, votes: cleanVotes };
          }),
        },
      };
    }
    return m;
  });

  await writeMoments(next);
  return NextResponse.json({ ok: true, moments: filterVisible(next, user.id) });
}

export async function DELETE(req: Request) {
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

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing post id." }, { status: 400 });
  }

  const existing = await readAllMoments();
  const next = existing.filter((m) => !(m.id === id && m.userId === user.id));
  await writeMoments(next);
  return NextResponse.json({ ok: true, moments: filterVisible(next, user.id) });
}
