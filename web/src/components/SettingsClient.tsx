"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  ExternalLink,
  Globe,
  LogOut,
  RefreshCw,
  Shield,
  Sparkles,
  User,
} from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import { APP_VERSION, showLocalPushNotification } from "@/components/PwaManager";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function SettingsClient({
  isSignedIn,
  displayName,
  handle,
  avatarUrl,
}: {
  isSignedIn: boolean;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [notifMsg, setNotifMsg] = useState<string | null>(null);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  const handleEnableAlerts = async () => {
    if (!("Notification" in window)) {
      setNotifMsg("Notifications are not supported in this browser.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setNotifMsg("Notifications enabled ✓");
      await showLocalPushNotification(
        "FoxPet AI Alerts Active 🔔",
        "You will receive alerts for DMs, followers, and focus sessions.",
        "/app"
      );
    } else {
      setNotifMsg("Permission denied. Enable notifications in browser settings.");
    }
  };

  const handleCheckUpdate = async () => {
    setUpdateMsg("Checking for updates...");
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: "SKIP_WAITING" });
          window.location.reload();
          return;
        }
      }
    }
    setUpdateMsg(`You are on the latest version (${APP_VERSION}) ✓`);
  };

  const handleLogout = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/auth");
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 px-4 pt-5 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      <div className="max-w-xl mx-auto space-y-4">
        <h1 className="text-xl font-extrabold text-white">Settings</h1>

        {/* Account Card */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full overflow-hidden bg-white/5 border border-white/15 flex items-center justify-center shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-slate-300" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">
                {displayName}
              </p>
              <p className="text-xs text-slate-400 truncate">@{handle}</p>
            </div>
          </div>
          <Link
            href={isSignedIn ? "/profile" : "/auth"}
            className="px-3.5 py-2 rounded-xl bg-orange-500 text-slate-950 font-bold text-xs shrink-0"
          >
            {isSignedIn ? "Edit Profile" : "Sign In"}
          </Link>
        </div>

        {/* Settings List */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 divide-y divide-white/5 overflow-hidden">
          <button
            type="button"
            onClick={() => void handleEnableAlerts()}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <Bell className="w-4 h-4 text-orange-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Push Notifications
                </p>
                <p className="text-[11px] text-slate-400">
                  {notifMsg || "DMs, new followers & focus streak alerts"}
                </p>
              </div>
            </div>
            <span className="text-xs text-orange-300 font-semibold">Enable</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCheckUpdate()}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <RefreshCw className="w-4 h-4 text-sky-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  App Version &amp; Updates
                </p>
                <p className="text-[11px] text-slate-400">
                  {updateMsg || `Installed: ${APP_VERSION}`}
                </p>
              </div>
            </div>
            <span className="text-xs text-sky-300 font-semibold">Check</span>
          </button>

          <Link
            href="/#store"
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition"
          >
            <div className="flex items-center gap-3">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-white">Pet Store</p>
                <p className="text-[11px] text-slate-400">
                  Unlock Normal, Rare &amp; Super Rare companions
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </Link>

          <Link
            href="/"
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition"
          >
            <div className="flex items-center gap-3">
              <Globe className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Full Website &amp; Windows App
                </p>
                <p className="text-[11px] text-slate-400">
                  Open FoxPet AI desktop landing page
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </Link>

          <Link
            href="/privacy"
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition"
          >
            <div className="flex items-center gap-3">
              <Shield className="w-4 h-4 text-slate-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Privacy &amp; Terms
                </p>
                <p className="text-[11px] text-slate-400">
                  100% private local screenshot policy
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </Link>
        </div>

        {isSignedIn && (
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </button>
        )}
      </div>

      <MobileAppNav />
    </div>
  );
}
