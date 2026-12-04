"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import DesktopNavbar from "@/components/DesktopNavbar";
import MobileAppNav from "@/components/MobileAppNav";
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Play,
  Plus,
  RotateCcw,
  Send,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type RoomPeer = {
  userId: string;
  handle: string;
  petName: string;
  petImage: string;
  level: number;
};

type RoomMessage = {
  id: string;
  handle: string;
  text: string;
  createdAt: string;
};

const PRESET_ROOMS = [
  { id: "deep-coding", name: "Deep Coding 💻", desc: "Builders & devs shipping in silence" },
  { id: "exam-prep", name: "Exam Prep 📚", desc: "JEE / NEET / College study sprint" },
  { id: "night-owls", name: "Night Owls 🌙", desc: "Late-night chill Pomodoro desk" },
];

export default function RoomsClient({
  initialEmail = null,
  initialAvatarUrl = null,
  myUserId,
  myHandle,
  myPetName,
  myPetImage,
  myLevel,
  initialRoomCode = null,
}: {
  initialEmail?: string | null;
  initialAvatarUrl?: string | null;
  myUserId: string;
  myHandle: string;
  myPetName: string;
  myPetImage: string;
  myLevel: number;
  initialRoomCode?: string | null;
}) {
  const [roomId, setRoomId] = useState(initialRoomCode || "deep-coding");
  const [customRoom, setCustomRoom] = useState("");
  const [copiedRoomLink, setCopiedRoomLink] = useState(false);
  const [peers, setPeers] = useState<RoomPeer[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const channelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof createSupabaseBrowserClient>>["channel"]
  > | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [timerRunning]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const selfPeer: RoomPeer = {
      userId: myUserId,
      handle: myHandle,
      petName: myPetName,
      petImage: myPetImage,
      level: myLevel,
    };

    if (!supabase) {
      setPeers([selfPeer]);
      return;
    }

    setMessages([]);
    const channel = supabase.channel(`focus-room:${roomId}`, {
      config: { presence: { key: myUserId } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<RoomPeer>();
        const list: RoomPeer[] = [];
        for (const entries of Object.values(state)) {
          if (entries[0]) list.push(entries[0]);
        }
        setPeers(list.length > 0 ? list : [selfPeer]);
      })
      .on("broadcast", { event: "room_chat" }, ({ payload }) => {
        const msg = payload as RoomMessage | undefined;
        if (!msg?.id) return;
        setMessages((prev) => [...prev.slice(-60), msg]);
      })
      .on("broadcast", { event: "room_timer" }, ({ payload }) => {
        const p = payload as { secondsLeft?: number; running?: boolean };
        if (typeof p.secondsLeft === "number") setSecondsLeft(p.secondsLeft);
        if (typeof p.running === "boolean") setTimerRunning(p.running);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track(selfPeer);
        }
      });

    channelRef.current = channel;
    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [roomId, myUserId, myHandle, myPetName, myPetImage, myLevel]);

  const broadcastTimer = (nextSeconds: number, nextRunning: boolean) => {
    setSecondsLeft(nextSeconds);
    setTimerRunning(nextRunning);
    void channelRef.current?.send({
      type: "broadcast",
      event: "room_timer",
      payload: { secondsLeft: nextSeconds, running: nextRunning },
    });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const msg: RoomMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      handle: myHandle,
      text,
      createdAt: new Date().toISOString(),
    };
    setDraft("");
    setMessages((prev) => [...prev.slice(-60), msg]);
    void channelRef.current?.send({
      type: "broadcast",
      event: "room_chat",
      payload: msg,
    });
  };

  const handleCreateRoom = () => {
    const lower = "abcdefghijklmnopqrstuvwxyz";
    const digits = "0123456789";
    const specials = "!@#$%*_-";
    const all = lower + digits + specials;
    const chars = [
      lower[Math.floor(Math.random() * lower.length)],
      digits[Math.floor(Math.random() * digits.length)],
      specials[Math.floor(Math.random() * specials.length)],
    ];
    for (let i = 3; i < 12; i++) {
      chars.push(all[Math.floor(Math.random() * all.length)]);
    }
    // Shuffle
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    setRoomId(chars.join(""));
  };

  const getRoomInviteUrl = () =>
    `${window.location.origin}/rooms?code=${encodeURIComponent(roomId)}`;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 md:pb-12 bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.14),_transparent_55%)]">
      <DesktopNavbar
        initialEmail={initialEmail}
        initialAvatarUrl={initialAvatarUrl}
        activeRoute="rooms"
      />
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 pt-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app"
              className="md:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white px-3 py-1.5 rounded-xl bg-white/5 border border-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              App Home
            </Link>
            <h1 className="text-lg font-extrabold text-white">
              Study With Friends · Focus Rooms
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateRoom}
              className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Room
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = customRoom.trim().slice(0, 32);
                if (clean) {
                  setRoomId(clean);
                  setCustomRoom("");
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={customRoom}
                onChange={(e) => setCustomRoom(e.target.value)}
                placeholder="Enter room code..."
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none w-36"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white cursor-pointer"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        {/* Active Room Code & Invite Link Bar */}
        <div className="rounded-2xl bg-[#11172a] border border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <span className="text-slate-400">Room Code: </span>
            <code className="px-2 py-0.5 rounded bg-white/10 text-orange-300 font-mono font-bold">
              {roomId}
            </code>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(getRoomInviteUrl());
                setCopiedRoomLink(true);
                setTimeout(() => setCopiedRoomLink(false), 2000);
              }}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedRoomLink ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-orange-400" />
              )}
              {copiedRoomLink ? "Invite Copied ✓" : "Copy Invite Link"}
            </button>
            <button
              type="button"
              onClick={async () => {
                const url = getRoomInviteUrl();
                const text = `Join my FoxPet AI Focus Room (${roomId}): ${url}`;
                if (navigator.share) {
                  try {
                    await navigator.share({ title: "Focus Room Invite", text, url });
                    return;
                  } catch {
                    // fallback
                  }
                }
                window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share
            </button>
          </div>
        </div>

        {/* Room Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {PRESET_ROOMS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRoomId(r.id)}
              className={`rounded-2xl p-4 text-left border transition cursor-pointer ${
                roomId === r.id
                  ? "bg-indigo-500/20 border-indigo-400/50"
                  : "bg-[#11172a] border-white/10 hover:border-white/25"
              }`}
            >
              <p className="text-sm font-bold text-white">{r.name}</p>
              <p className="text-xs text-slate-400 mt-0.5">{r.desc}</p>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.4fr_0.9fr] gap-5">
          {/* Virtual Desk Stage */}
          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div>
                <p className="text-xs text-indigo-300 font-semibold uppercase tracking-wider">
                  Room #{roomId}
                </p>
                <p className="text-xs text-slate-400 flex items-center gap-1.5 mt-1">
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  {peers.length} companion{peers.length === 1 ? "" : "s"} at desk
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 font-mono text-sm font-bold text-white">
                  <Clock className="w-3.5 h-3.5 text-orange-400" />
                  {mins}:{secs}
                </span>
                <button
                  type="button"
                  onClick={() => broadcastTimer(secondsLeft, !timerRunning)}
                  className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {timerRunning ? "Pause" : "Sync Start"}
                </button>
                <button
                  type="button"
                  onClick={() => broadcastTimer(25 * 60, false)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
                  title="Reset 25m"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 min-h-[240px]">
              {peers.map((p) => (
                <Link
                  key={p.userId}
                  href={`/u/@${encodeURIComponent(p.handle)}`}
                  className="rounded-2xl bg-[#090d1a] border border-white/10 hover:border-indigo-400/50 p-3 flex flex-col items-center text-center transition"
                >
                  <img
                    src={p.petImage}
                    alt={p.petName}
                    className={`w-16 h-16 object-contain ${
                      timerRunning ? "animate-bounce" : ""
                    }`}
                    style={{ animationDuration: "3s" }}
                  />
                  <span className="text-xs font-bold text-white mt-2 truncate max-w-full">
                    @{p.handle}
                  </span>
                  <span className="text-[10px] text-indigo-300 mt-0.5 flex items-center gap-1">
                    <Sparkles className="w-2.5 h-2.5" />
                    Lv. {p.level} · {p.petName}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Live Room Chat */}
          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 flex flex-col h-[380px]">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
              Room Chat
            </h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center">
                  Share your study goal with everyone in #{roomId}!
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-white/5 px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-orange-300">
                      @{m.handle}:{" "}
                    </span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="mt-3 flex gap-2">
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Say hi to the room..."
                className="flex-1 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>

      <MobileAppNav />
    </div>
  );
}
