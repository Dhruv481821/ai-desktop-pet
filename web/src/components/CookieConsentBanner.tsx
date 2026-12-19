"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem("foxpet_cookie_consent")) {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const choose = (choice: "essential" | "all") => {
    localStorage.setItem("foxpet_cookie_consent", choice);
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-50 rounded-2xl bg-[#11172a]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl text-slate-200"
    >
      <div className="flex items-start gap-3">
        <Cookie
          className="w-5 h-5 text-orange-400 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div className="space-y-2.5 text-xs leading-relaxed">
          <p className="text-slate-200">
            We use essential cookies for sign-in and saving your preferences. No
            ad trackers. Read our{" "}
            <Link
              href="/cookie-policy"
              className="text-orange-400 hover:text-orange-300 underline font-medium"
            >
              Cookie Policy
            </Link>
            .
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => choose("essential")}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold cursor-pointer transition"
            >
              Essential Only
            </button>
            <button
              type="button"
              onClick={() => choose("all")}
              className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-bold cursor-pointer transition"
            >
              Accept All
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
