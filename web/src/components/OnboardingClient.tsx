"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Sparkles, User } from "lucide-react";

export default function OnboardingClient({
  defaultUsername,
  nextPath,
}: {
  defaultUsername: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState(defaultUsername);
  const [pronouns, setPronouns] = useState("");
  const [gender, setGender] = useState("");
  const [focusGoal, setFocusGoal] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!username.trim()) {
      setError("Please choose a @username.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/profile/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          username: username.trim(),
          pronouns: pronouns.trim(),
          gender: gender.trim(),
          focusGoal: focusGoal.trim(),
          profileCompleted: true,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "Could not save your details.");
        setSaving(false);
        return;
      }
      window.dispatchEvent(new Event("foxpet-profile-updated"));
      router.push(nextPath || "/");
      router.refresh();
    } catch {
      setError("Network error while saving profile.");
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 flex items-center justify-center px-4 py-10 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.14),_transparent_55%)]">
      <div className="w-full max-w-md rounded-3xl bg-[#11172a] border border-white/15 p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-white/5 border border-white/15 flex items-center justify-center shrink-0">
            <User className="w-6 h-6 text-slate-300" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-300 uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              Welcome to FoxPet AI
            </div>
            <h1 className="text-xl font-extrabold text-white">
              Set Up Your Profile
            </h1>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Fill in your basic details before entering FoxPet AI. You can add a
          profile photo anytime from your Profile page.
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Full Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Dhruv Sharma"
              className="w-full rounded-xl bg-[#090d1a] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Username <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. dhruv_321"
              className="w-full rounded-xl bg-[#090d1a] border border-white/15 px-3.5 py-2.5 text-sm text-white font-mono placeholder:text-slate-500 focus:outline-none focus:border-orange-500/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Pronouns
              </label>
              <input
                type="text"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                placeholder="he/him, she/her"
                className="w-full rounded-xl bg-[#090d1a] border border-white/15 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Gender
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-xl bg-[#090d1a] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-orange-500/60"
              >
                <option value="">Select</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Focus Goal (Optional)
            </label>
            <input
              type="text"
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value)}
              placeholder="e.g. Daily DSA, Exam Prep, Deep Work"
              className="w-full rounded-xl bg-[#090d1a] border border-white/15 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/60"
            />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                Save &amp; Continue
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
