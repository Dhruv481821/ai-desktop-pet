"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, MailX } from "lucide-react";

export default function UnsubscribePage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setStatus(null);
    try {
      const res = await fetch("/api/account/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setStatus({ type: "err", text: data.error || "Could not unsubscribe." });
      } else {
        setStatus({
          type: "ok",
          text:
            data.message ||
            "You have been unsubscribed from optional FoxPet AI emails.",
        });
      }
    } catch {
      setStatus({ type: "err", text: "Network error. Please try again." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-200 px-4 py-10">
      <div className="max-w-lg mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to FoxPet AI
        </Link>

        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 md:p-8 space-y-4">
          <div className="flex items-center gap-2 text-orange-300 text-xs font-semibold uppercase tracking-wider">
            <MailX className="w-4 h-4" aria-hidden="true" />
            Email Preferences
          </div>
          <h1 className="text-2xl font-bold text-white">
            Unsubscribe from Emails
          </h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Opt out of optional product updates and promotional emails from
            FoxPet AI anytime. Essential security and payment receipts are still
            sent when you make a transaction.
          </p>

          <form onSubmit={handleSubmit} className="space-y-3 pt-2">
            <div>
              <label
                htmlFor="unsub-email"
                className="block text-xs font-medium text-slate-200 mb-1"
              >
                Email Address
              </label>
              <input
                id="unsub-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-400"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold text-sm cursor-pointer disabled:opacity-60 transition"
            >
              {loading ? "Updating..." : "Unsubscribe"}
            </button>
          </form>

          {status && (
            <div
              className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                status.type === "ok"
                  ? "bg-emerald-500/15 border border-emerald-400/30 text-emerald-200"
                  : "bg-rose-500/15 border border-rose-400/30 text-rose-200"
              }`}
            >
              {status.type === "ok" && (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{status.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
