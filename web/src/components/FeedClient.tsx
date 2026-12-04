"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  AtSign,
  BarChart2,
  Bookmark,
  Calendar,
  Clock,
  EyeOff,
  FileText,
  Flame,
  Heart,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  MoreVertical,
  PartyPopper,
  Send,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
  TrendingUp,
  User,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import type { MomentItem } from "@/app/api/feed/route";
import DesktopNavbar from "@/components/DesktopNavbar";
import MobileAppNav from "@/components/MobileAppNav";

function renderTextWithMentions(text: string) {
  const parts = text.split(/(@[a-zA-Z0-9_.-]+)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 1) {
      const handle = part.slice(1).toLowerCase();
      return (
        <Link
          key={idx}
          href={`/u/@${encodeURIComponent(handle)}`}
          className="text-orange-400 hover:underline font-semibold"
        >
          {part}
        </Link>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function FeedClient({
  isSignedIn,
  initialEmail,
  initialAvatarUrl,
  myUserId,
  myHandle,
  myName,
  myPetName,
  myPetImage,
  myLevel,
  myStreak,
  myFocusMinutes,
  initialFollowingIds,
  initialMoments,
}: {
  isSignedIn: boolean;
  initialEmail: string | null;
  initialAvatarUrl: string | null;
  myUserId: string;
  myHandle: string;
  myName: string;
  myPetName: string;
  myPetImage: string;
  myLevel: number;
  myStreak: number;
  myFocusMinutes: number;
  initialFollowingIds: string[];
  initialMoments: MomentItem[];
}) {
  const [moments, setMoments] = useState<MomentItem[]>(initialMoments);
  const [feedTab, setFeedTab] = useState<"all" | "saved" | "celebrations" | "polls">("all");
  const [text, setText] = useState("");
  const [posting, setPosting] = useState(false);

  // Rich Composer Attachments
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [doc, setDoc] = useState<{ name: string; url: string } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState(["", ""]);

  const [showEvent, setShowEvent] = useState(false);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [eventLocation, setEventLocation] = useState("");

  const [celebrationTitle, setCelebrationTitle] = useState("");
  const [showCelebration, setShowCelebration] = useState(false);

  const [scheduledFor, setScheduledFor] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);

  // Replies (with double-submit guard)
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  // 3-Dots Menu + Saved / Hidden / Following State
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [interestedIds, setInterestedIds] = useState<Set<string>>(() => new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(
    () => new Set(initialFollowingIds)
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("foxpet_saved_posts") || "[]");
      if (Array.isArray(s)) setSavedIds(new Set(s));
      const h = JSON.parse(localStorage.getItem("foxpet_hidden_posts") || "[]");
      if (Array.isArray(h)) setHiddenIds(new Set(h));
    } catch {
      // ignore
    }
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("compose") === "1"
    ) {
      composerRef.current?.focus();
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3000);
  };

  const handleFileUpload = async (file: File, kind: "image" | "doc") => {
    setUploadingMedia(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/feed/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (res.ok && json.url) {
        if (kind === "image") setImageUrl(json.url);
        else setDoc({ name: json.name || file.name, url: json.url });
      } else {
        showToast(json.error || "Upload failed.");
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSignedIn || posting) return;
    if (
      !text.trim() &&
      !imageUrl &&
      !doc &&
      !(showPoll && pollQuestion.trim()) &&
      !(showEvent && eventTitle.trim())
    ) {
      return;
    }

    setPosting(true);
    try {
      const postType: MomentItem["postType"] = showCelebration
        ? "celebration"
        : showEvent
          ? "event"
          : showPoll
            ? "poll"
            : "moment";

      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.trim(),
          petName: myPetName,
          petImage: myPetImage,
          level: myLevel,
          postType,
          imageUrl,
          doc,
          event:
            showEvent && eventTitle.trim()
              ? {
                  title: eventTitle.trim(),
                  date: eventDate,
                  location: eventLocation.trim() || "FoxPet Focus Room",
                }
              : null,
          poll:
            showPoll && pollQuestion.trim()
              ? {
                  question: pollQuestion.trim(),
                  options: pollOptions.filter((o) => o.trim()),
                }
              : null,
          celebrationTitle: showCelebration
            ? celebrationTitle.trim() || "Milestone Unlocked! 🎉"
            : null,
          scheduledFor:
            showSchedule && scheduledFor
              ? new Date(scheduledFor).toISOString()
              : null,
        }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.moments)) {
        setMoments(json.moments);
        setText("");
        setImageUrl(null);
        setDoc(null);
        setShowPoll(false);
        setPollQuestion("");
        setPollOptions(["", ""]);
        setShowEvent(false);
        setEventTitle("");
        setEventDate("");
        setEventLocation("");
        setShowCelebration(false);
        setCelebrationTitle("");
        setShowSchedule(false);
        setScheduledFor("");
        showToast(
          showSchedule && scheduledFor
            ? "Post scheduled ✓"
            : "Posted to Feed ✓"
        );
      } else {
        showToast(json.error || "Could not post.");
      }
    } finally {
      setPosting(false);
    }
  };

  const handleLike = async (momentId: string) => {
    if (!isSignedIn) return;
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

  const handleVote = async (momentId: string, optionIndex: number) => {
    if (!isSignedIn) {
      showToast("Sign in to vote in polls.");
      return;
    }
    const res = await fetch("/api/feed", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ momentId, action: "vote", optionIndex }),
    });
    const json = await res.json();
    if (res.ok && Array.isArray(json.moments)) {
      setMoments(json.moments);
    }
  };

  const handleReply = async (e: React.FormEvent, momentId: string) => {
    e.preventDefault();
    const clean = replyDraft.trim();
    if (!isSignedIn || !clean || replyBusy) return;
    setReplyBusy(true);
    setReplyDraft("");
    try {
      const res = await fetch("/api/feed", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          momentId,
          action: "reply",
          replyText: clean,
        }),
      });
      const json = await res.json();
      if (res.ok && Array.isArray(json.moments)) {
        setMoments(json.moments);
      }
    } finally {
      setReplyBusy(false);
    }
  };

  const handleDeletePost = async (momentId: string) => {
    setMenuOpenId(null);
    setMoments((prev) => prev.filter((m) => m.id !== momentId));
    await fetch(`/api/feed?id=${encodeURIComponent(momentId)}`, {
      method: "DELETE",
    });
    showToast("Post deleted");
  };

  const toggleSavePost = (momentId: string) => {
    setMenuOpenId(null);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(momentId)) {
        next.delete(momentId);
        showToast("Removed from Saved");
      } else {
        next.add(momentId);
        showToast("Post saved ✓");
      }
      localStorage.setItem("foxpet_saved_posts", JSON.stringify([...next]));
      return next;
    });
  };

  const handleNotInterested = (momentId: string) => {
    setMenuOpenId(null);
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.add(momentId);
      localStorage.setItem("foxpet_hidden_posts", JSON.stringify([...next]));
      return next;
    });
    showToast("Marked as Not Interested");
  };

  const handleToggleFollow = async (targetUserId: string, targetHandle: string) => {
    setMenuOpenId(null);
    if (!isSignedIn) return;
    const isFollowing = followingIds.has(targetUserId);
    setFollowingIds((prev) => {
      const next = new Set(prev);
      if (isFollowing) next.delete(targetUserId);
      else next.add(targetUserId);
      return next;
    });
    await fetch("/api/social/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetHandle,
        action: isFollowing ? "unfollow" : "follow",
      }),
    });
    showToast(isFollowing ? `Unfollowed @${targetHandle}` : `Following @${targetHandle} ✓`);
  };

  const visibleMoments = useMemo(() => {
    return moments.filter((m) => {
      if (hiddenIds.has(m.id)) return false;
      if (feedTab === "saved") return savedIds.has(m.id);
      if (feedTab === "celebrations") return m.postType === "celebration";
      if (feedTab === "polls") return Boolean(m.poll || m.event);
      return true;
    });
  }, [moments, hiddenIds, feedTab, savedIds]);

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 md:pb-12 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      {/* Desktop Website Navbar */}
      <DesktopNavbar
        initialEmail={initialEmail}
        initialAvatarUrl={initialAvatarUrl}
        activeRoute="feed"
      />

      {/* Mobile Header */}
      <div className="md:hidden sticky top-0 z-30 h-14 px-4 bg-[#0a0f1e]/90 backdrop-blur-md border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Link
            href="/app"
            className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-300"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h1 className="text-base font-extrabold text-white flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-orange-400" />
            Feed
          </h1>
        </div>
        <Link
          href="/focus"
          className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-orange-500/15 border border-orange-400/35 text-orange-300"
        >
          + Focus
        </Link>
      </div>

      {/* Full-Width 3-Column Layout on Desktop, Clean Stack on Mobile */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 pt-6 grid grid-cols-1 lg:grid-cols-[280px_1fr_300px] gap-6">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden lg:block space-y-4">
          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden bg-white/5 border border-white/15 flex items-center justify-center shrink-0">
                {initialAvatarUrl ? (
                  <img
                    src={initialAvatarUrl}
                    alt={myName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6 text-slate-300" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">{myName}</p>
                <p className="text-xs text-slate-400 truncate">@{myHandle}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[#090d1a] rounded-2xl p-3 border border-white/5">
              <div>
                <p className="text-sm font-extrabold text-white">Lv.{myLevel}</p>
                <p className="text-[10px] text-slate-400">Pet Level</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-orange-400">{myStreak}d</p>
                <p className="text-[10px] text-slate-400">Streak</p>
              </div>
              <div>
                <p className="text-sm font-extrabold text-emerald-400">{myFocusMinutes}m</p>
                <p className="text-[10px] text-slate-400">Focused</p>
              </div>
            </div>

            {isSignedIn && (
              <button
                type="button"
                onClick={() => {
                  setText(
                    `📊 My FoxPet Progress: ${myFocusMinutes} mins focused · ${myStreak}-Day Streak 🔥 · ${myPetName} (Lv. ${myLevel})!`
                  );
                  composerRef.current?.focus();
                }}
                className="w-full py-2.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-orange-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Share My Progress
              </button>
            )}
          </div>

          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-4 space-y-1.5 text-xs font-semibold">
            {(
              [
                { id: "all", label: "All Feed Posts" },
                { id: "saved", label: `Saved Posts (${savedIds.size})` },
                { id: "celebrations", label: "Celebrations 🎉" },
                { id: "polls", label: "Polls & Events 📅" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFeedTab(t.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl transition cursor-pointer ${
                  feedTab === t.id
                    ? "bg-orange-500 text-slate-950 font-bold"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </aside>

        {/* Center Feed Column */}
        <main className="space-y-5 min-w-0">
          {/* Mobile Filter Pills */}
          <div className="flex lg:hidden gap-2 overflow-x-auto pb-1">
            {(
              [
                { id: "all", label: "All" },
                { id: "saved", label: `Saved (${savedIds.size})` },
                { id: "celebrations", label: "🎉 Celebrations" },
                { id: "polls", label: "📊 Polls & Events" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFeedTab(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                  feedTab === t.id
                    ? "bg-orange-500 text-slate-950 font-bold"
                    : "bg-[#11172a] border border-white/10 text-slate-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Rich Post Composer */}
          {isSignedIn ? (
            <form
              onSubmit={handlePost}
              className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3 shadow-xl"
            >
              <div className="flex items-start gap-3">
                <img
                  src={myPetImage}
                  alt={myPetName}
                  className="w-10 h-10 object-contain rounded-xl bg-[#090d1a] p-1 border border-white/10 shrink-0"
                />
                <textarea
                  ref={composerRef}
                  rows={2}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Share progress, study notes, @mention friends, or a celebration...`}
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none resize-none"
                />
              </div>

              {/* Attachment Previews */}
              {imageUrl && (
                <div className="relative rounded-2xl overflow-hidden border border-white/10 max-h-64">
                  <img src={imageUrl} alt="Attachment" className="w-full object-cover max-h-64" />
                  <button
                    type="button"
                    onClick={() => setImageUrl(null)}
                    className="absolute top-2 right-2 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {doc && (
                <div className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-2 text-sky-300 truncate">
                    <FileText className="w-4 h-4 shrink-0" />
                    {doc.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDoc(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {showCelebration && (
                <div className="rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                    <span>🎉 Celebration Milestone</span>
                    <button type="button" onClick={() => setShowCelebration(false)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={celebrationTitle}
                    onChange={(e) => setCelebrationTitle(e.target.value)}
                    placeholder="e.g. Completed BCA / 7-Day Focus Streak!"
                    className="w-full rounded-xl bg-[#090d1a] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
              )}

              {showPoll && (
                <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-300">
                    <span>📊 Create Poll</span>
                    <button type="button" onClick={() => setShowPoll(false)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask a question..."
                    className="w-full rounded-xl bg-[#090d1a] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                  {pollOptions.map((opt, idx) => (
                    <input
                      key={idx}
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) =>
                          prev.map((o, i) => (i === idx ? e.target.value : o))
                        )
                      }
                      placeholder={`Option ${idx + 1}`}
                      className="w-full rounded-xl bg-[#090d1a] border border-white/10 px-3 py-1.5 text-xs text-white"
                    />
                  ))}
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((p) => [...p, ""])}
                      className="text-[11px] text-indigo-300 font-semibold cursor-pointer"
                    >
                      + Add Option
                    </button>
                  )}
                </div>
              )}

              {showEvent && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-emerald-300">
                    <span>📅 Study Event</span>
                    <button type="button" onClick={() => setShowEvent(false)} className="cursor-pointer">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event title (e.g. Late Night DSA Sprint)"
                    className="w-full rounded-xl bg-[#090d1a] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="datetime-local"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="rounded-xl bg-[#090d1a] border border-white/10 px-3 py-1.5 text-xs text-white"
                    />
                    <input
                      type="text"
                      value={eventLocation}
                      onChange={(e) => setEventLocation(e.target.value)}
                      placeholder="Room or Link"
                      className="rounded-xl bg-[#090d1a] border border-white/10 px-3 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              )}

              {showSchedule && (
                <div className="rounded-2xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-300 inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-orange-400" />
                    Schedule for:
                  </span>
                  <input
                    type="datetime-local"
                    value={scheduledFor}
                    onChange={(e) => setScheduledFor(e.target.value)}
                    className="rounded-xl bg-[#090d1a] border border-white/10 px-3 py-1.5 text-xs text-white"
                  />
                  <button type="button" onClick={() => setShowSchedule(false)} className="cursor-pointer">
                    <X className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              )}

              {/* Hidden File Inputs */}
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f, "image");
                }}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.txt,.md,.ppt,.pptx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileUpload(f, "doc");
                }}
              />

              {/* Composer Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => imgInputRef.current?.click()}
                    title="Add Image"
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-sky-400" />
                    Image
                  </button>
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => docInputRef.current?.click()}
                    title="Attach Document"
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-emerald-400" />
                    Docs
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setText((t) => (t ? `${t} @` : "@"));
                      composerRef.current?.focus();
                    }}
                    title="Mention @username"
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <AtSign className="w-3.5 h-3.5 text-orange-400" />
                    Mention
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPoll((s) => !s)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <BarChart2 className="w-3.5 h-3.5 text-indigo-400" />
                    Poll
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowEvent((s) => !s)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-teal-400" />
                    Event
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCelebration((s) => !s)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <PartyPopper className="w-3.5 h-3.5 text-amber-400" />
                    Celebrate
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSchedule((s) => !s)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5 text-rose-400" />
                    Schedule
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={posting || uploadingMedia}
                  className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {posting || uploadingMedia ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  {showSchedule && scheduledFor ? "Schedule" : "Post"}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-2xl bg-[#11172a] border border-white/10 p-4 text-center text-xs text-slate-300">
              <Link href="/auth?next=/feed" className="text-orange-400 font-bold underline">
                Sign in
              </Link>{" "}
              to share progress, polls, events, and cheer on friends!
            </div>
          )}

          {/* Feed Cards */}
          <div className="space-y-4">
            {visibleMoments.length === 0 ? (
              <div className="rounded-3xl bg-[#11172a] border border-white/10 p-10 text-center text-xs text-slate-400">
                No posts in this view yet.
              </div>
            ) : (
              visibleMoments.map((m) => {
                const liked = m.likes.includes(myUserId);
                const isOwn = m.userId === myUserId;
                const isFollowingAuthor = followingIds.has(m.userId);
                const isSaved = savedIds.has(m.id);
                const totalPollVotes = m.poll
                  ? m.poll.options.reduce((acc, o) => acc + o.votes.length, 0)
                  : 0;

                return (
                  <article
                    key={m.id}
                    className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3 relative"
                  >
                    {/* Header + 3 Dots Menu */}
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/u/@${encodeURIComponent(m.handle)}`}
                        className="flex items-center gap-3 min-w-0"
                      >
                        <div className="w-10 h-10 rounded-full overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                          {m.avatarUrl ? (
                            <img
                              src={m.avatarUrl}
                              alt={m.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <User className="w-4 h-4 text-slate-300" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {m.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">
                            @{m.handle} ·{" "}
                            {new Date(m.createdAt).toLocaleDateString()}
                            {m.scheduledFor &&
                              new Date(m.scheduledFor).getTime() > Date.now() && (
                                <span className="ml-1.5 text-amber-300 font-semibold">
                                  · Scheduled
                                </span>
                              )}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-[11px] text-indigo-200">
                          <img
                            src={m.petImage}
                            alt={m.petName}
                            className="w-4 h-4 object-contain"
                          />
                          <Sparkles className="w-3 h-3 text-amber-300" />
                          Lv. {m.level}
                        </div>

                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setMenuOpenId((c) => (c === m.id ? null : m.id))
                            }
                            aria-label="Post options"
                            className="p-1.5 rounded-full hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>

                          {menuOpenId === m.id && (
                            <div className="absolute right-0 mt-1 w-48 rounded-2xl bg-[#0d1324] border border-white/15 shadow-2xl py-1.5 z-20 text-xs">
                              <button
                                type="button"
                                onClick={() => toggleSavePost(m.id)}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/5 text-left text-slate-200 cursor-pointer"
                              >
                                <Bookmark
                                  className={`w-3.5 h-3.5 ${
                                    isSaved ? "text-amber-400 fill-amber-400" : ""
                                  }`}
                                />
                                {isSaved ? "Unsave Post" : "Save Post"}
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  setMenuOpenId(null);
                                  const url = `${window.location.origin}/feed`;
                                  if (navigator.share) {
                                    await navigator.share({
                                      title: `${m.name} on FoxPet AI`,
                                      text: m.text,
                                      url,
                                    }).catch(() => null);
                                  } else {
                                    await navigator.clipboard?.writeText(`${m.text}\n${url}`);
                                    showToast("Post link copied ✓");
                                  }
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/5 text-left text-slate-200 cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5 text-sky-400" />
                                Share Post
                              </button>

                              {!isOwn && isSignedIn && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleFollow(m.userId, m.handle)
                                  }
                                  className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/5 text-left text-slate-200 cursor-pointer"
                                >
                                  {isFollowingAuthor ? (
                                    <UserMinus className="w-3.5 h-3.5 text-rose-400" />
                                  ) : (
                                    <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                                  )}
                                  {isFollowingAuthor
                                    ? `Unfollow @${m.handle}`
                                    : `Follow @${m.handle}`}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setInterestedIds((p) => new Set([...p, m.id]));
                                  showToast("Marked Interested 👍");
                                }}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/5 text-left text-slate-200 cursor-pointer"
                              >
                                <ThumbsUp
                                  className={`w-3.5 h-3.5 ${
                                    interestedIds.has(m.id) ? "text-emerald-400" : ""
                                  }`}
                                />
                                Interested
                              </button>

                              <button
                                type="button"
                                onClick={() => handleNotInterested(m.id)}
                                className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/5 text-left text-slate-300 cursor-pointer"
                              >
                                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                Not Interested
                              </button>

                              {isOwn && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeletePost(m.id)}
                                  className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-rose-500/15 text-left text-rose-300 cursor-pointer border-t border-white/5 mt-1 pt-2"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Delete Post
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Celebration Banner */}
                    {m.celebrationTitle && (
                      <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 to-orange-500/15 border border-amber-400/35 px-4 py-2.5 text-xs font-bold text-amber-200 flex items-center gap-2">
                        <PartyPopper className="w-4 h-4 text-amber-300 shrink-0" />
                        {m.celebrationTitle}
                      </div>
                    )}

                    {/* Body Text with @mentions */}
                    {m.text && (
                      <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                        {renderTextWithMentions(m.text)}
                      </p>
                    )}

                    {/* Image Attachment */}
                    {m.imageUrl && (
                      <div className="rounded-2xl overflow-hidden border border-white/10 bg-[#090d1a]">
                        <img
                          src={m.imageUrl}
                          alt="Post attachment"
                          className="w-full max-h-96 object-cover"
                        />
                      </div>
                    )}

                    {/* Doc Attachment */}
                    {m.doc && (
                      <a
                        href={m.doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 px-4 py-3 text-xs transition"
                      >
                        <span className="inline-flex items-center gap-2 text-sky-300 font-semibold truncate">
                          <FileText className="w-4 h-4 shrink-0" />
                          {m.doc.name}
                        </span>
                        <span className="text-slate-400 shrink-0">Download ↗</span>
                      </a>
                    )}

                    {/* Event Card */}
                    {m.event && (
                      <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/30 p-3.5 space-y-1">
                        <p className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" />
                          {m.event.title}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          {m.event.date
                            ? new Date(m.event.date).toLocaleString()
                            : "Upcoming"}{" "}
                          · {m.event.location}
                        </p>
                      </div>
                    )}

                    {/* Interactive Poll */}
                    {m.poll && (
                      <div className="rounded-2xl bg-[#090d1a] border border-white/10 p-3.5 space-y-2">
                        <p className="text-xs font-bold text-white">
                          {m.poll.question}
                        </p>
                        <div className="space-y-1.5">
                          {m.poll.options.map((opt, idx) => {
                            const pct =
                              totalPollVotes > 0
                                ? Math.round((opt.votes.length / totalPollVotes) * 100)
                                : 0;
                            const votedThis = opt.votes.includes(myUserId);
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => void handleVote(m.id, idx)}
                                className={`w-full relative overflow-hidden rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                                  votedThis
                                    ? "border-indigo-400/60 bg-indigo-500/15"
                                    : "border-white/10 bg-white/5 hover:bg-white/10"
                                }`}
                              >
                                <div
                                  className="absolute inset-y-0 left-0 bg-indigo-500/20 transition-all"
                                  style={{ width: `${pct}%` }}
                                />
                                <div className="relative flex items-center justify-between">
                                  <span className="font-medium text-white">
                                    {opt.text}
                                  </span>
                                  <span className="text-[11px] text-slate-300 font-semibold">
                                    {pct}% ({opt.votes.length})
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Like & Reply Counts */}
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

                    {/* Replies */}
                    {(m.replies.length > 0 || replyOpenId === m.id) && (
                      <div className="pt-2 border-t border-white/5 space-y-2">
                        {m.replies.map((r) => (
                          <div
                            key={r.id}
                            className="text-xs bg-white/5 rounded-xl px-3 py-2"
                          >
                            <Link
                              href={`/u/@${encodeURIComponent(r.handle)}`}
                              className="font-bold text-orange-300 hover:underline"
                            >
                              @{r.handle}:{" "}
                            </Link>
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
                              disabled={replyBusy}
                              className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
                            />
                            <button
                              type="submit"
                              disabled={replyBusy || !replyDraft.trim()}
                              className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                            >
                              {replyBusy ? "..." : "Reply"}
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </main>

        {/* Right Sidebar (Desktop) */}
        <aside className="hidden lg:block space-y-4">
          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Quick Actions
            </h2>
            <div className="space-y-2 text-xs font-semibold">
              <Link
                href="/focus"
                className="block w-full px-3.5 py-2.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-400/35 text-orange-300"
              >
                ⏱️ Start Focus Timer
              </Link>
              <Link
                href="/rooms"
                className="block w-full px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200"
              >
                🎧 Join Study Room
              </Link>
              <Link
                href="/#store"
                className="block w-full px-3.5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200"
              >
                🐾 Browse Pet Store
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 right-5 z-50 rounded-2xl bg-[#11172a] border border-orange-400/40 px-4 py-2.5 text-xs font-semibold text-white shadow-2xl">
          {toastMsg}
        </div>
      )}

      <MobileAppNav />
    </div>
  );
}
