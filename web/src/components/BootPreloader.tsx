"use client";

import { useEffect, useState } from "react";

export default function BootPreloader() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Android APK already shows a native pre-loader in MainActivity.onCreate
    const isApk =
      Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
      /; wv\)/i.test(navigator.userAgent) ||
      window.location.search.includes("apk=");

    if (isApk || sessionStorage.getItem("foxpet_boot_shown") === "1") {
      return;
    }

    sessionStorage.setItem("foxpet_boot_shown", "1");
    setVisible(true);

    const hideTimer = setTimeout(() => {
      setFading(true);
      setTimeout(() => setVisible(false), 220);
    }, 550);

    return () => clearTimeout(hideTimer);
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-[#090d1a] text-slate-100 select-none transition-opacity duration-200 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center gap-4 px-6 text-center">
        <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-orange-500/25 to-indigo-500/25 border border-orange-400/30 flex items-center justify-center shadow-2xl shadow-orange-500/20">
          <img
            src="/assets/fox.png"
            alt="FoxPet AI"
            className="w-12 h-12 object-contain animate-bounce"
          />
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-extrabold tracking-tight text-white">
            FoxPet <span className="text-orange-400">AI</span>
          </h2>
          <p className="text-xs text-slate-400">Loading your companion...</p>
        </div>

        <div className="w-44 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-orange-400 via-amber-300 to-indigo-400 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
