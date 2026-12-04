"use client";

import { useState } from "react";
import { Download, HeartHandshake, Sparkles } from "lucide-react";

interface CompatibilityResult {
  score: number;
  vibeLabel: string;
  targetName: string;
  targetHandle: string;
  sharedPetsCount: number;
  sharedApps: string[];
  sameActivePet: boolean;
  targetActivePet: string;
}

export default function CompatibilityWidget({
  defaultTargetHandle = "",
  sourceHandleDefault = "",
  showSourceInput = false,
}: {
  defaultTargetHandle?: string;
  sourceHandleDefault?: string;
  showSourceInput?: boolean;
}) {
  const [targetHandle, setTargetHandle] = useState(defaultTargetHandle);
  const [sourceHandle, setSourceHandle] = useState(sourceHandleDefault);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompatibilityResult | null>(null);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    const t = targetHandle.trim().replace(/^@+/, "");
    if (!t) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const qs = new URLSearchParams({ target: t });
      if (showSourceInput && sourceHandle.trim()) {
        qs.set("source", sourceHandle.trim().replace(/^@+/, ""));
      }
      const res = await fetch(`/api/profile/compatibility?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Could not check compatibility.");
      } else {
        setResult(json as CompatibilityResult);
      }
    } catch {
      setError("Network error while checking compatibility.");
    } finally {
      setLoading(false);
    }
  }

  function handleDownloadStoryCard() {
    if (!result) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, "#090d1a");
    grad.addColorStop(0.5, "#171f3b");
    grad.addColorStop(1, "#2b1633");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    // Glow circle
    ctx.fillStyle = "rgba(249, 115, 22, 0.22)";
    ctx.beginPath();
    ctx.arc(540, 820, 320, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fdba74";
    ctx.font = "bold 42px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("FOXPET AI · WEEKLY COMPATIBILITY", 540, 260);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 70px sans-serif";
    ctx.fillText(`@${sourceHandleDefault || "you"}  ×  @${result.targetHandle}`, 540, 420);

    ctx.fillStyle = "#f97316";
    ctx.font = "bold 240px sans-serif";
    ctx.fillText(`${result.score}%`, 540, 880);

    ctx.fillStyle = "#f9a8d4";
    ctx.font = "bold 52px sans-serif";
    ctx.fillText(result.vibeLabel, 540, 1060);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "38px sans-serif";
    ctx.fillText(
      `${result.sharedPetsCount} Shared Companions${
        result.sameActivePet ? " · Same Active Pet!" : ""
      }`,
      540,
      1180
    );

    ctx.fillStyle = "#94a3b8";
    ctx.font = "34px sans-serif";
    ctx.fillText("Try yours at foxdesk-ai.vercel.app", 540, 1740);

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `foxpet-compatibility-${result.targetHandle}.png`;
    a.click();
  }

  return (
    <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-pink-500/15 border border-pink-400/30 text-pink-300 flex items-center justify-center">
            <HeartHandshake className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-white">
              Weekly Compatibility Challenge
            </h2>
            <p className="text-xs text-slate-400">
              Enter any friend&apos;s @username to compare pets &amp; download a
              Story Card!
            </p>
          </div>
        </div>
      </div>

      <form onSubmit={handleCheck} className="flex flex-wrap gap-2.5">
        {showSourceInput && (
          <input
            type="text"
            value={sourceHandle}
            onChange={(e) => setSourceHandle(e.target.value)}
            placeholder="Your @username"
            required
            className="flex-1 min-w-[160px] px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-pink-400"
          />
        )}
        {!defaultTargetHandle && (
          <input
            type="text"
            value={targetHandle}
            onChange={(e) => setTargetHandle(e.target.value)}
            placeholder="Enter friend's @username"
            required
            className="flex-1 min-w-[180px] px-3.5 py-2.5 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-pink-400"
          />
        )}
        <button
          type="submit"
          disabled={loading}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-orange-500 text-white text-xs font-bold hover:brightness-110 cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          {loading
            ? "Checking..."
            : defaultTargetHandle
            ? `Check Compatibility with @${defaultTargetHandle}`
            : "Check Compatibility"}
        </button>
      </form>

      {error && (
        <div className="px-3.5 py-2 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="rounded-2xl bg-[#0d1326] border border-pink-400/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-pink-300 font-semibold">
              {result.vibeLabel}
            </div>
            <div className="text-sm font-bold text-white mt-0.5">
              You &amp; {result.targetName} (@{result.targetHandle})
            </div>
            <div className="text-xs text-slate-400 mt-1 flex flex-wrap gap-x-3 gap-y-1">
              <span>{result.sharedPetsCount} shared companions</span>
              {result.sameActivePet && (
                <span className="text-emerald-300">· Same active pet!</span>
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadStoryCard}
              className="mt-3 px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-pink-300" />
              Download Story Card 📸
            </button>
          </div>

          <div className="shrink-0 text-center px-4 py-2 rounded-2xl bg-pink-500/15 border border-pink-400/30">
            <div className="text-2xl font-extrabold text-pink-300">
              {result.score}%
            </div>
            <div className="text-[10px] text-slate-300 uppercase tracking-wider">
              Match
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
