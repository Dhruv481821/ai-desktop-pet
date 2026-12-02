"use client";

import { useState } from "react";
import { MessageSquarePlus, Send } from "lucide-react";

export default function FeedbackSection() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("feature");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, category, message }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setStatus({ type: "ok", text: json.message });
        setName("");
        setEmail("");
        setMessage("");
      } else {
        setStatus({
          type: "err",
          text: json.error || "Could not submit feedback.",
        });
      }
    } catch {
      setStatus({ type: "err", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="feedback" className="py-12 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1440px] mx-auto">
      <div className="rounded-3xl bg-[#11172a]/90 border border-white/10 p-6 md:p-8 grid lg:grid-cols-[0.9fr_1.1fr] gap-8 items-start">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-400/30 text-orange-300 text-xs font-medium mb-3">
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Community Feedback
          </div>
          <h2 className="text-2xl md:text-3xl font-bold text-white">
            Suggest Animals or Features
          </h2>
          <p className="text-sm text-slate-400 mt-2 leading-relaxed">
            Want a specific animal added to FoxPet AI, found a bug, or have a
            feature idea? Send us a quick note — it goes straight to the
            FoxPet AI dashboard.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name *"
              className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (optional)"
              className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400"
            />
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0d1326] border border-white/15 text-sm text-white focus:outline-none focus:border-orange-400"
          >
            <option value="feature">Feature Request</option>
            <option value="animal_idea">Suggest New Animal Pet</option>
            <option value="bug">Report a Bug</option>
            <option value="general">General Feedback</option>
          </select>

          <textarea
            required
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your feedback or animal suggestion..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400 resize-none"
          />

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {busy ? "Sending..." : "Submit Feedback"}
          </button>

          {status && (
            <div
              className={`p-3 rounded-xl text-xs ${
                status.type === "ok"
                  ? "bg-emerald-500/15 border border-emerald-400/30 text-emerald-200"
                  : "bg-rose-500/15 border border-rose-400/30 text-rose-200"
              }`}
            >
              {status.text}
            </div>
          )}
        </form>
      </div>
    </section>
  );
}
