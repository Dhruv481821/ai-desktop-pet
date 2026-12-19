"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Download,
  Flame,
  Music,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { showLocalPushNotification } from "@/components/PwaManager";
import DesktopNavbar from "@/components/DesktopNavbar";
import MobileAppNav from "@/components/MobileAppNav";
import { getPetCoinPrice, type UserEconomy } from "@/lib/economyStore";
import { FALLBACK_PET_CATALOG, type PetRarity } from "@/lib/pets";

type SoundMode = "off" | "rain" | "lofi" | "brown";

export default function FocusClient({
  isSignedIn,
  initialEmail = null,
  initialAvatarUrl = null,
  initialActivePetId = "fox",
  initialUnlockedIds = ["fox", "cat", "bot"],
  petName: initialPetName,
  petImage: initialPetImage,
  initialEconomy,
  initialCurrentLevelXp,
  initialNextLevelXp,
  initialStreak,
}: {
  isSignedIn: boolean;
  initialEmail?: string | null;
  initialAvatarUrl?: string | null;
  initialActivePetId?: string;
  initialUnlockedIds?: string[];
  petName: string;
  petImage: string;
  initialEconomy: UserEconomy;
  initialCurrentLevelXp: number;
  initialNextLevelXp: number;
  initialStreak: number;
}) {
  const [economy, setEconomy] = useState<UserEconomy>(initialEconomy);
  const [activePetId, setActivePetId] = useState(initialActivePetId);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(
    () => new Set(initialUnlockedIds)
  );
  const [coinsModalOpen, setCoinsModalOpen] = useState(false);
  const [storeFilter, setStoreFilter] = useState<PetRarity>("normal");
  const [storeMsg, setStoreMsg] = useState<string | null>(null);
  const [buyingId, setBuyingId] = useState<string | null>(null);

  const activePetObj = FALLBACK_PET_CATALOG.find((p) => p.id === activePetId);
  const petName = activePetObj?.name || initialPetName;
  const petImage = activePetObj?.preview_image_url || initialPetImage;
  const [currentLevelXp, setCurrentLevelXp] = useState(initialCurrentLevelXp);
  const [nextLevelXp, setNextLevelXp] = useState(initialNextLevelXp);
  const [streak, setStreak] = useState(initialStreak);

  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [soundMode, setSoundMode] = useState<SoundMode>("off");
  const [completing, setCompleting] = useState(false);
  const [sessionClaimed, setSessionClaimed] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const [sharedMoment, setSharedMoment] = useState(false);
  const [taskNote, setTaskNote] = useState("Deep focus session");

  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopAudioRef = useRef<(() => void) | null>(null);

  // Countdown interval
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRunning(false);
          void handleCompleteSession(presetMinutes);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [running, presetMinutes]);

  // Web Audio API Ambient Focus Sound Synthesizer
  useEffect(() => {
    if (stopAudioRef.current) {
      stopAudioRef.current();
      stopAudioRef.current = null;
    }
    if (soundMode === "off") return;

    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;

    const ctx = audioCtxRef.current ?? new Ctx();
    audioCtxRef.current = ctx;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.16;
    masterGain.connect(ctx.destination);

    if (soundMode === "rain" || soundMode === "brown") {
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = soundMode === "rain" ? "bandpass" : "lowpass";
      filter.frequency.value = soundMode === "rain" ? 950 : 280;

      noise.connect(filter);
      filter.connect(masterGain);
      noise.start();

      stopAudioRef.current = () => {
        try {
          noise.stop();
          noise.disconnect();
          masterGain.disconnect();
        } catch {
          // ignore
        }
      };
    } else if (soundMode === "lofi") {
      // Warm ambient Fmaj7 pad
      const freqs = [174.61, 220.0, 261.63, 329.63];
      const oscs = freqs.map((f) => {
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.06;
        osc.connect(g);
        g.connect(masterGain);
        osc.start();
        return osc;
      });
      stopAudioRef.current = () => {
        oscs.forEach((o) => {
          try {
            o.stop();
            o.disconnect();
          } catch {
            // ignore
          }
        });
        try {
          masterGain.disconnect();
        } catch {
          // ignore
        }
      };
    }

    return () => {
      if (stopAudioRef.current) {
        stopAudioRef.current();
        stopAudioRef.current = null;
      }
    };
  }, [soundMode]);

  const selectPreset = (mins: number) => {
    setRunning(false);
    setPresetMinutes(mins);
    setSecondsLeft(mins * 60);
    setSessionClaimed(false);
    setRewardBanner(null);
    setSharedMoment(false);
  };

  const handleCompleteSession = async (mins: number) => {
    if (sessionClaimed || completing) return;
    if (!isSignedIn) {
      setSessionClaimed(true);
      setRewardBanner("Session complete! Sign in to save XP, FoxCoins & Streak.");
      return;
    }
    setCompleting(true);
    try {
      const res = await fetch("/api/economy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete_focus", minutes: mins }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setSessionClaimed(true);
        setEconomy(json.economy);
        setCurrentLevelXp(json.currentLevelXp ?? 0);
        setNextLevelXp(json.nextLevelXp ?? 40);
        if (typeof json.streak === "number") setStreak(json.streak);
        const msg = `+${json.earnedCoins} FoxCoin${json.earnedCoins === 1 ? "" : "s"} 🪙 · +${json.earnedXp} XP${
          json.leveledUp ? ` · LEVEL UP! Lv. ${json.economy.level} 🎉` : ""
        }`;
        setRewardBanner(msg);
        void showLocalPushNotification(
          `${petName} Focus Complete! 🔥`,
          msg,
          "/focus"
        );
      } else {
        setRewardBanner(json.error || "Complete the full timer to claim coins.");
      }
    } finally {
      setCompleting(false);
    }
  };

  const handleShareStoryCard = async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 720;
    canvas.height = 1280;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 720, 1280);
    grad.addColorStop(0, "#090d1a");
    grad.addColorStop(0.5, "#151936");
    grad.addColorStop(1, "#1e1224");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 1280);

    // Subtle radial glow behind pet
    const glow = ctx.createRadialGradient(360, 440, 20, 360, 440, 240);
    glow.addColorStop(0, "rgba(249,115,22,0.35)");
    glow.addColorStop(1, "rgba(249,115,22,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(100, 180, 520, 520);

    // Brand header
    ctx.fillStyle = "#fb923c";
    ctx.font = "bold 28px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FOXPET AI · FOCUS SESSION", 360, 110);

    // Load pet image
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        ctx.drawImage(img, 200, 240, 320, 320);
        resolve();
      };
      img.onerror = () => resolve();
      img.src = petImage;
    });

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 46px sans-serif";
    ctx.fillText(`${presetMinutes}m Deep Focus`, 360, 640);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "28px sans-serif";
    const safeTask = (taskNote.trim() || "Focus Sprint").slice(0, 34);
    ctx.fillText(`"${safeTask}" with ${petName}`, 360, 700);

    // Stats pill
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(90, 770, 540, 110);
    ctx.strokeStyle = "rgba(251,146,60,0.45)";
    ctx.lineWidth = 2;
    ctx.strokeRect(90, 770, 540, 110);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText(
      `🔥 ${streak}d Streak   ·   Lv. ${economy.level}   ·   +${presetMinutes} Coins`,
      360,
      835
    );

    ctx.fillStyle = "#94a3b8";
    ctx.font = "24px sans-serif";
    ctx.fillText("Try free (1st 100 get 1 Free Pet):", 360, 1080);
    ctx.fillStyle = "#fb923c";
    ctx.font = "bold 30px sans-serif";
    ctx.fillText("foxdesk-ai.vercel.app", 360, 1125);

    const blob = await new Promise<Blob | null>((res) =>
      canvas.toBlob(res, "image/png")
    );
    if (!blob) return;

    const file = new File([blob], "foxpet-focus-story.png", {
      type: "image/png",
    });
    if (
      typeof navigator !== "undefined" &&
      navigator.canShare &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          files: [file],
          title: "My FoxPet AI Focus Session",
          text: `Just focused ${presetMinutes}m with ${petName}! Try FoxPet AI: https://foxdesk-ai.vercel.app`,
        });
        return;
      } catch {
        // fallback to download
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "foxpet-focus-story.png";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShareMoment = async () => {
    if (!isSignedIn || sharedMoment) return;
    const text = `Just finished ${presetMinutes}m of "${taskNote.trim() || "Deep Focus"}" with ${petName} (Lv. ${economy.level}) 🔥`;
    const res = await fetch("/api/feed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, petName, petImage, level: economy.level }),
    });
    if (res.ok) {
      setSharedMoment(true);
    }
  };

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secsDisplay = String(secondsLeft % 60).padStart(2, "0");
  const xpRange = Math.max(1, nextLevelXp - currentLevelXp);
  const xpProgress = Math.min(
    100,
    Math.max(0, Math.round(((economy.xp - currentLevelXp) / xpRange) * 100))
  );

  const auraClass =
    economy.level >= 25
      ? "ring-4 ring-amber-400/70 shadow-[0_0_40px_rgba(251,191,36,0.4)]"
      : economy.level >= 15
        ? "ring-4 ring-purple-400/60 shadow-[0_0_35px_rgba(192,132,252,0.35)]"
        : economy.level >= 8
          ? "ring-4 ring-sky-400/60 shadow-[0_0_30px_rgba(56,189,248,0.3)]"
          : "ring-2 ring-orange-400/40 shadow-[0_0_25px_rgba(249,115,22,0.25)]";

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 md:pb-12 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.16),_transparent_55%)]">
      <DesktopNavbar
        initialEmail={initialEmail}
        initialAvatarUrl={initialAvatarUrl}
        activeRoute="focus"
      />

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 pt-5 space-y-5">
        {/* Top Bar (App Home hidden on desktop) */}
        <div className="flex items-center justify-between">
          <Link
            href="/app"
            className="md:hidden inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            App Home
          </Link>
          <div className="hidden md:block">
            <h1 className="text-xl font-extrabold text-white">
              Focus Companion Timer
            </h1>
            <p className="text-xs text-slate-400">
              1 min = 1 FoxCoin 🪙 · Level up your companion &amp; unlock pets
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setStoreMsg(null);
                setCoinsModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-300 text-xs font-bold transition cursor-pointer shadow"
              title="Open FoxCoins Wallet & Quick Pet Store"
            >
              <Coins className="w-3.5 h-3.5" />
              {economy.coins} 🪙
            </button>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-400/30 text-orange-300 text-xs font-bold">
              <Flame className="w-3.5 h-3.5" />
              {streak}d
            </span>
          </div>
        </div>

        {/* Main Focus Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 sm:p-8 text-center space-y-6 shadow-2xl">
          <div className="flex items-center justify-between text-xs">
            <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 font-semibold">
              Lv. {economy.level} · {economy.mood}
            </span>
            <span className="text-slate-400">
              {economy.totalFocusMinutes} mins total
            </span>
          </div>

          {/* Animated Pet Stage */}
          <div className="flex flex-col items-center">
            <div
              className={`w-36 h-36 rounded-full bg-[#090d1a] flex items-center justify-center p-4 transition-transform ${
                running ? "animate-bounce" : ""
              } ${auraClass}`}
              style={{ animationDuration: "2.8s" }}
            >
              <img
                src={petImage}
                alt={petName}
                className="w-28 h-28 object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)]"
              />
            </div>
            <h1 className="text-lg font-extrabold text-white mt-4">
              {petName}
            </h1>
            <div className="w-48 mt-2">
              <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all"
                  style={{ width: `${xpProgress}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                {economy.xp} XP · {xpProgress}% to Lv.{" "}
                {Math.min(50, economy.level + 1)}
              </p>
            </div>
          </div>

          {/* Timer Display */}
          <div className="text-5xl sm:text-6xl font-mono font-extrabold tracking-tight text-white">
            {minsDisplay}:{secsDisplay}
          </div>

          {/* Task Input */}
          <input
            type="text"
            value={taskNote}
            onChange={(e) => setTaskNote(e.target.value)}
            placeholder="What are you focusing on?"
            className="w-full max-w-sm mx-auto block rounded-xl bg-white/5 border border-white/10 px-4 py-2 text-xs text-center text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50"
          />

          {/* Preset Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {[1, 15, 25, 50].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => selectPreset(m)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  presetMinutes === m
                    ? "bg-orange-500 text-slate-950 font-bold"
                    : "bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                }`}
              >
                {m === 1 ? "1m Quick" : `${m}m`}
              </button>
            ))}
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="px-7 py-3 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-slate-950 font-bold text-sm inline-flex items-center gap-2 shadow-lg cursor-pointer"
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4" /> Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" /> Start Focus
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => selectPreset(presetMinutes)}
              title="Reset timer"
              className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {secondsLeft === 0 && !sessionClaimed && (
              <button
                type="button"
                disabled={completing}
                onClick={() => void handleCompleteSession(presetMinutes)}
                className="px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {completing
                  ? "Claiming..."
                  : `Claim +${presetMinutes} FoxCoin${presetMinutes === 1 ? "" : "s"} 🪙`}
              </button>
            )}
          </div>
          <p className="text-[11px] text-slate-400">
            Rate: <strong className="text-amber-300">1 min = 1 FoxCoin 🪙</strong> · Reward unlocks when timer hits 00:00
          </p>

          {/* Ambient Sound Bar */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] text-slate-400 inline-flex items-center gap-1 mr-1">
              {soundMode === "off" ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-orange-400" />
              )}
              Focus Audio:
            </span>
            {(
              [
                { id: "off", label: "Off" },
                { id: "rain", label: "🌧️ Rain" },
                { id: "lofi", label: "🎵 Lo-Fi Pad" },
                { id: "brown", label: "🌊 Brown Noise" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSoundMode(s.id)}
                className={`px-3 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                  soundMode === s.id
                    ? "bg-indigo-500/25 border border-indigo-400/50 text-indigo-200"
                    : "bg-white/5 border border-white/10 text-slate-400 hover:text-white"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {rewardBanner && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/35 p-4 space-y-2">
              <p className="text-xs font-bold text-emerald-300 flex items-center justify-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {rewardBanner}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleShareStoryCard()}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Share Story Card
                </button>
                {isSignedIn && (
                  <>
                    <button
                      type="button"
                      onClick={handleShareMoment}
                      disabled={sharedMoment}
                      className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Share2 className="w-3.5 h-3.5 text-orange-400" />
                      {sharedMoment ? "Shared to Feed ✓" : "Share Mini-Moment"}
                    </button>
                    <Link
                      href="/feed"
                      className="px-3.5 py-1.5 rounded-xl bg-orange-500/20 text-xs font-semibold text-orange-300"
                    >
                      View Feed →
                    </Link>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Daily Quests Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              Daily Quests (Earn FoxCoins 🪙)
            </h2>
            <Link
              href="/#pet-store"
              className="text-xs font-semibold text-orange-300 hover:underline"
            >
              Spend Coins →
            </Link>
          </div>
          <div className="space-y-2 text-xs">
            {[
              {
                done: economy.quests.focus_session,
                label: "Complete 1 Focus Session",
                reward: "+30 🪙",
              },
              {
                done: economy.quests.streak_checkin,
                label: "Keep Daily Focus Streak Alive",
                reward: "+20 XP",
              },
            ].map((q) => (
              <div
                key={q.label}
                className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5 border border-white/5"
              >
                <span className="flex items-center gap-2 text-slate-200">
                  <CheckCircle2
                    className={`w-4 h-4 ${
                      q.done ? "text-emerald-400" : "text-slate-600"
                    }`}
                  />
                  {q.label}
                </span>
                <span className="font-semibold text-amber-300">{q.reward}</span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* FoxCoins Wallet & Quick Pet Store Modal */}
      {coinsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCoinsModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-[#11172a] border border-white/15 max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between shrink-0">
              <div>
                <p className="text-xs text-amber-300 font-bold uppercase tracking-wider">
                  FoxCoins Wallet
                </p>
                <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-400" />
                  {economy.coins} FoxCoins
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCoinsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 pt-3 pb-2 flex gap-1.5 overflow-x-auto shrink-0 border-b border-white/5">
              {(
                [
                  { id: "normal", label: "Normal" },
                  { id: "rare", label: "Rare" },
                  { id: "super_rare", label: "Super Rare" },
                  { id: "special", label: "Special ✨" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setStoreFilter(t.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 cursor-pointer ${
                    storeFilter === t.id
                      ? "bg-orange-500 text-slate-950 font-bold"
                      : "bg-white/5 text-slate-300"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {storeMsg && (
              <div className="mx-5 mt-3 rounded-xl bg-indigo-500/15 border border-indigo-400/30 px-3 py-2 text-xs text-indigo-200 shrink-0">
                {storeMsg}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 gap-3">
              {FALLBACK_PET_CATALOG.filter((p) => p.rarity === storeFilter).map(
                (pet) => {
                  const cost = getPetCoinPrice(pet.price_inr, pet.rarity);
                  const isUnlocked = unlockedIds.has(pet.id) || pet.is_free;
                  const isActive = activePetId === pet.id;
                  const canAfford = economy.coins >= cost;
                  const busy = buyingId === pet.id;

                  return (
                    <div
                      key={pet.id}
                      className="rounded-2xl bg-[#090d1a] border border-white/10 p-3 flex flex-col justify-between text-center"
                    >
                      <div>
                        {pet.preview_image_url ? (
                          <img
                            src={pet.preview_image_url}
                            alt={pet.name}
                            className="w-14 h-14 object-contain mx-auto"
                          />
                        ) : (
                          <div
                            className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center border border-white/15"
                            style={{ backgroundColor: `${pet.accent_color}22` }}
                          >
                            <Sparkles
                              className="w-5 h-5"
                              style={{ color: pet.accent_color }}
                            />
                          </div>
                        )}
                        <p className="text-xs font-bold text-white mt-2 truncate">
                          {pet.name}
                        </p>
                      </div>

                      {isActive ? (
                        <span className="mt-2 py-1.5 rounded-xl bg-orange-500/20 text-orange-300 text-[11px] font-bold">
                          Active ✓
                        </span>
                      ) : isUnlocked ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setBuyingId(pet.id);
                            try {
                              const r = await fetch("/api/profile/active-pet", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ petId: pet.id }),
                              });
                              if (r.ok) {
                                setActivePetId(pet.id);
                                setStoreMsg(`${pet.name} is now active! ✨`);
                              }
                            } finally {
                              setBuyingId(null);
                            }
                          }}
                          className="mt-2 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-[11px] font-bold cursor-pointer"
                        >
                          {busy ? "..." : "Activate"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAfford || busy || !isSignedIn}
                          onClick={async () => {
                            setBuyingId(pet.id);
                            setStoreMsg(null);
                            try {
                              const r = await fetch("/api/economy", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "unlock_pet",
                                  petId: pet.id,
                                }),
                              });
                              const j = await r.json();
                              if (r.ok && j.ok) {
                                setEconomy(j.economy);
                                setUnlockedIds(
                                  (prev) => new Set([...prev, pet.id])
                                );
                                setStoreMsg(`Unlocked ${pet.name} with ${cost} 🪙!`);
                              } else {
                                setStoreMsg(j.error || "Could not unlock.");
                              }
                            } finally {
                              setBuyingId(null);
                            }
                          }}
                          className={`mt-2 py-1.5 px-2 rounded-xl text-[11px] font-bold transition ${
                            canAfford && isSignedIn
                              ? "bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer"
                              : "bg-white/5 text-slate-400 opacity-70 cursor-not-allowed"
                          }`}
                        >
                          {busy
                            ? "Buying..."
                            : canAfford
                              ? `Buy · ${cost} 🪙`
                              : `Need ${cost} 🪙`}
                        </button>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}

      <MobileAppNav />
    </div>
  );
}
