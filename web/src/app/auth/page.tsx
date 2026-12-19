"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Gift, Lock, Mail, Sparkles } from "lucide-react";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";

type AuthMode = "signin" | "signup" | "magic";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const configured = isSupabaseConfigured();

  async function handleGoogle() {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    setLoading(true);
    setMessage(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/`,
      },
    });
    if (error) {
      setMessage({ type: "err", text: error.message });
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setMessage({ type: "err", text: "Supabase is not configured." });
      return;
    }

    setLoading(true);
    setMessage(null);

    if (mode === "magic") {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
        },
      });
      setLoading(false);
      if (error) {
        setMessage({ type: "err", text: error.message });
      } else {
        setMessage({
          type: "ok",
          text: "Check your email inbox for your one-click login link!",
        });
      }
      return;
    }

    if (mode === "signup") {
      if (!ageConfirmed) {
        setLoading(false);
        setMessage({
          type: "err",
          text: "Please confirm you are 13+ years old (or have parent/guardian consent).",
        });
        return;
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/`,
          data: {
            age_consent: true,
            age_consent_at: new Date().toISOString(),
          },
        },
      });
      setLoading(false);
      if (error) {
        setMessage({ type: "err", text: error.message });
      } else if (data.session) {
        const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
        const needsOnboarding =
          meta.profile_completed !== true &&
          !(typeof meta.display_name === "string" && meta.display_name.trim());
        router.push(needsOnboarding ? "/onboarding" : "/");
        router.refresh();
      } else {
        setMessage({
          type: "ok",
          text: "Account created! Check your email to confirm, then sign in.",
        });
      }
      return;
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setLoading(false);
    if (error) {
      setMessage({ type: "err", text: error.message });
    } else {
      const meta = (data.user?.user_metadata ?? {}) as Record<string, unknown>;
      const needsOnboarding =
        meta.profile_completed !== true &&
        !(typeof meta.display_name === "string" && meta.display_name.trim());
      router.push(needsOnboarding ? "/onboarding" : "/");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs text-slate-400 hover:text-white mb-6"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to FoxPet AI
        </Link>

        <div className="rounded-3xl bg-[#11172a] border border-white/15 p-6 md:p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-3">
            <img
              src="/assets/app_icon.png"
              alt="FoxPet AI"
              className="w-10 h-10 rounded-xl"
            />
            <div>
              <h1 className="text-xl font-bold text-white">
                FoxPet AI Account
              </h1>
              <p className="text-xs text-slate-400">
                Save your unlocked pets &amp; sync across devices
              </p>
            </div>
          </div>

          <div className="mb-5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex items-center gap-2.5 text-xs text-emerald-200">
            <Gift className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Launch Offer:</strong> First 100 users get{" "}
              <strong>1 Normal Pet FREE</strong> on their 1st login!
            </span>
          </div>

          {!configured && (
            <div className="mb-4 p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs">
              Supabase environment variables are not connected.
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/5 border border-white/10 mb-5 text-xs">
            {(
              [
                { id: "signin", label: "Sign In" },
                { id: "signup", label: "Create Account" },
                { id: "magic", label: "Email Link" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setMessage(null);
                }}
                className={`py-2 rounded-lg font-medium transition cursor-pointer ${
                  mode === t.id
                    ? "bg-orange-500 text-slate-950 font-semibold"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400"
                />
              </div>
            </div>

            {mode !== "magic" && (
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-white/5 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {mode === "signup" && (
              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ageConfirmed}
                  onChange={(e) => setAgeConfirmed(e.target.checked)}
                  required
                  className="mt-0.5 rounded border-white/25 bg-white/5 accent-orange-500"
                />
                <span>
                  I confirm I am at least 13 years old (or have parent/guardian
                  consent) and agree to the{" "}
                  <Link
                    href="/terms"
                    className="text-orange-400 hover:text-orange-300 underline"
                  >
                    Terms
                  </Link>{" "}
                  and{" "}
                  <Link
                    href="/privacy"
                    className="text-orange-400 hover:text-orange-300 underline"
                  >
                    Privacy Policy
                  </Link>
                  .
                </span>
              </label>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-semibold text-sm hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {loading
                ? "Please wait..."
                : mode === "signup"
                ? "Create Account"
                : mode === "magic"
                ? "Send Magic Login Link"
                : "Sign In"}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3 text-[11px] text-slate-500">
            <div className="h-px flex-1 bg-white/10" />
            OR
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-white text-slate-900 font-semibold text-sm hover:bg-slate-100 transition cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-orange-500" />
            Continue with Google
          </button>

          <div className="mt-4 pt-4 border-t border-white/10 text-center text-xs text-slate-400">
            {mode === "signup" ? (
              <>
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setMessage(null);
                  }}
                  className="text-orange-400 hover:text-orange-300 font-semibold cursor-pointer"
                >
                  Sign In
                </button>
              </>
            ) : (
              <>
                New to FoxPet AI?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setMessage(null);
                  }}
                  className="text-orange-400 hover:text-orange-300 font-semibold cursor-pointer"
                >
                  Create New Account →
                </button>
              </>
            )}
          </div>

          {message && (
            <div
              className={`mt-4 p-3 rounded-xl text-xs ${
                message.type === "ok"
                  ? "bg-emerald-500/15 border border-emerald-400/30 text-emerald-200"
                  : "bg-rose-500/15 border border-rose-400/30 text-rose-200"
              }`}
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
