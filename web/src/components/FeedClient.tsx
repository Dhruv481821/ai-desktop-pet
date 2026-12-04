"use client";

import { useState } from "react";
import Link from "next/link";
import MobileAppNav from "@/components/MobileAppNav";
import {
  ArrowLeft,
  Flame,
  Heart,
  MessageCircle,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import type { MomentItem } from "@/app/api/feed/route";

export default function FeedClient({
  isSignedIn,
  myUserId,
  myPetName,
  myPetImage,
  myLevel,
  initialMoments,
}: {
  isSignedIn: boolean;
  myUserId: string;
  myPetName: string;
  myPetImage: string;
  myLevel: number;
  initialMoments: MomentItem[];
}) {
  const [moments, setMoments] = useState<MomentItem[]>(initialMoments);
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || !text.trim() || posting) return;
    setPosting(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.trim(),
          petName: myPetName,
          petImage: myPetImage,
          level: myLevel,
        }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.moments)) {
        setMoments(json.moments);
        setText("");
      }
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (momentId: string) => {
    if (!isSignedIn) return;
    // Optimistic toggle
    setMoments((prev) =>
      prev.map((m) => {
        if (m.id !== momentId) return m;
        const liked = m.likes.includes(myUserId);
        return {
          ...m,
          likes: liked
            ? m.likes.filter((id) => id !== myUserId)
            : [...m.likes, myUserId],
        };
      })
    );
    await fetch("/api/feed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ momentId, action: "like" }),
    });
  };

  const handleReply = async (e: React.FormEvent, momentId: string) => {
    e.preventDefault();
    if (!isSignedIn || !replyDraft.trim()) return;
    const res = await fetch("/api/feed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        momentId,
        action: "reply",
        replyText: replyDraft.trim(),
      }),
    });
    const json = await res.json();
    if (res.ok && Array.isArray(json.moments)) {
      setMoments(json.moments);
      setReplyDraft("");
    }
  };

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 px-4 py-6 pb-24 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white px-3 py-1.5 rounded-xl bg-white/5 border border-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              App Home
            </Link>
            <h1 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              Mini-Moments Feed
            </h1>
          </div>
          <Link
            href="/focus"
            className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-orange-500/15 border border-orange-400/35 text-orange-300"
          >
            + Start Focus
          </Link>
        </div>

        {/* Compose */}
        {isSignedIn ? (
          <form
            onSubmit={handlePost}
            className="rounded-3xl bg-[#11172a] border border-white/10 p-4 space-y-3"
          >
            <div className="flex items-center gap-3">
              <img
                src={myPetImage}
                alt={myPetName}
                className="w-10 h-10 object-contain rounded-xl bg-[#090d1a] p-1 border border-white/10"
              />
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={`Share a focus win with ${myPetName} (Lv. ${myLevel})...`}
                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-white/5">
              <span className="text-[11px] text-slate-400">
                Tagged: {myPetName} · Lv. {myLevel}
              </span>
              <button
                type="submit"
                disabled={!text.trim() || posting}
                className="px-4 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {posting ? "Posting..." : "Post Moment"}
              </button>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl bg-[#11172a] border border-white/10 p-4 text-center text-xs text-slate-300">
            <Link href="/auth?next=/feed" className="text-orange-400 font-bold underline">
              Sign in
            </Link>{" "}
            to share your focus moments and cheer on friends!
          </div>
        )}

        {/* Moments List */}
        <div className="space-y-4">
          {moments.length === 0 ? (
            <div className="rounded-3xl bg-[#11172a] border border-white/10 p-10 text-center text-xs text-slate-400">
              No moments yet — be the first to share a focus milestone!
            </div>
          ) : (
            moments.map((m) => {
              const liked = m.likes.includes(myUserId);
              return (
                <div
                  key={m.id}
                  className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <Link
                      href={`/u/@${encodeURIComponent(m.handle)}`}
                      className="flex items-center gap-3 min-w-0"
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                        {m.avatarUrl ? (
                          <img
                            src={m.avatarUrl}
                            alt={m.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-4 h-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {m.name}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          @{m.handle} ·{" "}
                          {new Date(m.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </Link>

                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-[11px] text-indigo-200 shrink-0">
                      <img
                        src={m.petImage}
                        alt={m.petName}
                        className="w-4 h-4 object-contain"
                      />
                      <Sparkles className="w-3 h-3 text-amber-300" />
                      Lv. {m.level}
                    </div>
                  </div>

                  <p className="text-sm text-slate-100 leading-relaxed">
                    {m.text}
                  </p>

                  <div className="flex items-center gap-4 pt-1 text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => void handleLike(m.id)}
                      className={`inline-flex items-center gap-1.5 transition cursor-pointer ${
                        liked ? "text-rose-400 font-bold" : "hover:text-white"
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${liked ? "fill-rose-400" : ""}`}
                      />
                      {m.likes.length}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setReplyOpenId((curr) => (curr === m.id ? null : m.id))
                      }
                      className="inline-flex items-center gap-1.5 hover:text-white transition cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      {m.replies.length}
                    </button>
                  </div>

                  {(m.replies.length > 0 || replyOpenId === m.id) && (
                    <div className="pt-2 border-t border-white/5 space-y-2">
                      {m.replies.map((r) => (
                        <div
                          key={r.id}
                          className="text-xs bg-white/5 rounded-xl px-3 py-2"
                        >
                          <span className="font-bold text-orange-300">
                            @{r.handle}:{" "}
                          </span>
                          <span className="text-slate-200">{r.text}</span>
                        </div>
                      ))}

                      {replyOpenId === m.id && isSignedIn && (
                        <form
                          onSubmit={(e) => void handleReply(e, m.id)}
                          className="flex gap-2"
                        >
                          <input
                            type="text"
                            value={replyDraft}
                            onChange={(e) => setReplyDraft(e.target.value)}
                            placeholder="Write a reply..."
                            className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer"
                          >
                            Reply
                          </button>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <MobileAppNav />
    </div>
  );
}
