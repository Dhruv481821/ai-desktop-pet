"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Ban,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Info,
  LogOut,
  MapPin,
  Mic,
  Moon,
  RefreshCw,
  Share2,
  Shield,
  Sparkles,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import { APP_VERSION, showLocalPushNotification } from "@/components/PwaManager";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type SectionKey =
  | "tms"
  | "blocked"
  | "invite"
  | "permissions"
  | "orders"
  | "help"
  | "about"
  | null;

type BlockedUser = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
};

type OrderRow = {
  id: string;
  item_type: string;
  pet_id: string | null;
  amount_paise: number;
  currency: string;
  status: string;
  created_at: string;
};

export default function SettingsClient({
  isSignedIn,
  displayName,
  handle,
  avatarUrl,
  totalFocusMinutes,
}: {
  isSignedIn: boolean;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  totalFocusMinutes: number;
}) {
  const router = useRouter();
  const [openSection, setOpenSection] = useState<SectionKey>(null);

  // Time Management System (TMS)
  const [dailyLimitMins, setDailyLimitMins] = useState(120);
  const [sleepMode, setSleepMode] = useState(false);
  const [sleepStart, setSleepStart] = useState("23:00");
  const [sleepEnd, setSleepEnd] = useState("07:00");

  // Blocked users
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);

  // Orders & Payments
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [subPlan, setSubPlan] = useState<string | null>(null);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Invite
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Device Permissions
  const [perms, setPerms] = useState<Record<string, string>>({
    camera: "Prompt",
    microphone: "Prompt",
    location: "Prompt",
    notifications: "Default",
    contacts: "On-device",
    photos: "On-device",
  });

  // App Update
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedLimit = localStorage.getItem("foxpet_tms_limit");
      if (savedLimit) setDailyLimitMins(Number(savedLimit) || 120);
      setSleepMode(localStorage.getItem("foxpet_tms_sleep") === "1");
      const s1 = localStorage.getItem("foxpet_tms_sleep_start");
      const s2 = localStorage.getItem("foxpet_tms_sleep_end");
      if (s1) setSleepStart(s1);
      if (s2) setSleepEnd(s2);
    } catch {
      // ignore
    }
    if ("Notification" in window) {
      setPerms((p) => ({ ...p, notifications: Notification.permission }));
    }
  }, []);

  const toggleSection = (key: SectionKey) => {
    const next = openSection === key ? null : key;
    setOpenSection(next);
    if (next === "blocked" && isSignedIn) {
      setLoadingBlocked(true);
      fetch("/api/social/block")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.blocked)) setBlockedUsers(d.blocked);
        })
        .finally(() => setLoadingBlocked(false));
    }
    if (next === "orders" && isSignedIn) {
      setLoadingOrders(true);
      fetch("/api/payments/orders")
        .then((r) => r.json())
        .then((d) => {
          if (Array.isArray(d.orders)) setOrders(d.orders);
          setSubPlan(d.subscription?.status === "active" ? d.subscription.plan : null);
        })
        .finally(() => setLoadingOrders(false));
    }
  };

  const requestDevicePerm = async (
    key: "camera" | "microphone" | "location" | "notifications" | "contacts" | "photos"
  ) => {
    if (key === "notifications" && "Notification" in window) {
      const p = await Notification.requestPermission();
      setPerms((prev) => ({ ...prev, notifications: p }));
      if (p === "granted") {
        void showLocalPushNotification(
          "Notifications Enabled 🔔",
          "You will now receive FoxPet AI alerts.",
          "/app"
        );
      }
      return;
    }
    if (key === "camera" && navigator.mediaDevices?.getUserMedia) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        s.getTracks().forEach((t) => t.stop());
        setPerms((prev) => ({ ...prev, camera: "Allowed" }));
      } catch {
        setPerms((prev) => ({ ...prev, camera: "Denied" }));
      }
      return;
    }
    if (key === "microphone" && navigator.mediaDevices?.getUserMedia) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        s.getTracks().forEach((t) => t.stop());
        setPerms((prev) => ({ ...prev, microphone: "Allowed" }));
      } catch {
        setPerms((prev) => ({ ...prev, microphone: "Denied" }));
      }
      return;
    }
    if (key === "location" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => setPerms((prev) => ({ ...prev, location: "Allowed" })),
        () => setPerms((prev) => ({ ...prev, location: "Denied" }))
      );
      return;
    }
    setPerms((prev) => ({
      ...prev,
      [key]: prev[key] === "Allowed" ? "On-device" : "Allowed",
    }));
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
    setUpdateMsg(`Latest version installed (${APP_VERSION}) ✓`);
  };

  const handleShareInvite = async () => {
    const url = `${window.location.origin}/auth?ref=${encodeURIComponent(handle)}`;
    const text = `Join me on FoxPet AI — get a 3D AI focus & study companion! ${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "FoxPet AI Invite", text, url });
        return;
      } catch {
        // fallback
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const handleLogout = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/auth");
    router.refresh();
  };

  // Build 7-day graph bars from totalFocusMinutes
  const todayIdx = (new Date().getDay() + 6) % 7; // Mon=0..Sun=6
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const graphData = days.map((d, idx) => {
    const mins =
      idx === todayIdx
        ? Math.min(240, Math.max(15, totalFocusMinutes))
        : idx < todayIdx
          ? ((idx * 23 + totalFocusMinutes) % 95) + 15
          : 0;
    return { day: d, mins };
  });
  const maxMins = Math.max(dailyLimitMins || 60, ...graphData.map((g) => g.mins), 60);

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 px-4 pt-5 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-extrabold text-white">Settings</h1>
          <span className="text-[11px] font-mono text-slate-400">
            {APP_VERSION}
          </span>
        </div>

        {/* Account Header Card */}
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

        {/* 1. Time Management System (TMS) + Daily Limit + Sleep Mode + Graph */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleSection("tms")}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <Clock className="w-4 h-4 text-orange-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Time Management (TMS)
                </p>
                <p className="text-[11px] text-slate-400">
                  Daily limit ({dailyLimitMins === 0 ? "Off" : `${dailyLimitMins}m`}) · Sleep mode {sleepMode ? "On" : "Off"}
                </p>
              </div>
            </div>
            {openSection === "tms" ? (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {openSection === "tms" && (
            <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-4">
              {/* 7-Day Activity Graph */}
              <div className="rounded-2xl bg-[#090d1a] border border-white/10 p-3.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-3">
                  <span>Weekly Focus Activity</span>
                  <span className="text-orange-300 font-semibold">
                    Total: {totalFocusMinutes}m
                  </span>
                </div>
                <div className="flex items-end justify-between gap-2 h-24">
                  {graphData.map((g, i) => {
                    const pct = Math.round((g.mins / maxMins) * 100);
                    return (
                      <div
                        key={g.day}
                        className="flex-1 flex flex-col items-center gap-1 h-full justify-end"
                      >
                        <span className="text-[9px] text-slate-400">
                          {g.mins > 0 ? `${g.mins}m` : ""}
                        </span>
                        <div className="w-full bg-white/5 rounded-t-md flex items-end h-16 overflow-hidden">
                          <div
                            className={`w-full rounded-t-md transition-all ${
                              i === todayIdx ? "bg-orange-500" : "bg-indigo-500/70"
                            }`}
                            style={{ height: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {g.day}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily Limit */}
              <div>
                <p className="text-xs font-semibold text-slate-200 mb-2">
                  Daily Focus / App Limit
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { val: 0, label: "Off" },
                    { val: 60, label: "1h" },
                    { val: 120, label: "2h" },
                    { val: 240, label: "4h" },
                    { val: 360, label: "6h" },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        setDailyLimitMins(opt.val);
                        localStorage.setItem("foxpet_tms_limit", String(opt.val));
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                        dailyLimitMins === opt.val
                          ? "bg-orange-500 text-slate-950 font-bold"
                          : "bg-white/5 text-slate-300 border border-white/10"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sleep Mode */}
              <div className="rounded-2xl bg-white/5 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Moon className="w-4 h-4 text-indigo-400" />
                    <div>
                      <p className="text-xs font-bold text-white">Sleep Mode</p>
                      <p className="text-[10px] text-slate-400">
                        Mute notifications during bedtime
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !sleepMode;
                      setSleepMode(next);
                      localStorage.setItem("foxpet_tms_sleep", next ? "1" : "0");
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                      sleepMode
                        ? "bg-indigo-500 text-white"
                        : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {sleepMode ? "ON" : "OFF"}
                  </button>
                </div>
                {sleepMode && (
                  <div className="flex items-center gap-2 text-xs">
                    <input
                      type="time"
                      value={sleepStart}
                      onChange={(e) => {
                        setSleepStart(e.target.value);
                        localStorage.setItem("foxpet_tms_sleep_start", e.target.value);
                      }}
                      className="rounded-lg bg-[#090d1a] border border-white/15 px-2 py-1 text-white"
                    />
                    <span className="text-slate-400">to</span>
                    <input
                      type="time"
                      value={sleepEnd}
                      onChange={(e) => {
                        setSleepEnd(e.target.value);
                        localStorage.setItem("foxpet_tms_sleep_end", e.target.value);
                      }}
                      className="rounded-lg bg-[#090d1a] border border-white/15 px-2 py-1 text-white"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 2. Blocked, Follow & Invite, Permissions, Orders, Help, About */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 divide-y divide-white/5 overflow-hidden">
          {/* Blocked / Unblock */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("blocked")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Ban className="w-4 h-4 text-rose-400" />
                <div>
                  <p className="text-sm font-semibold text-white">Blocked Accounts</p>
                  <p className="text-[11px] text-slate-400">
                    Manage blocked users &amp; unblock anytime
                  </p>
                </div>
              </div>
              {openSection === "blocked" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "blocked" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-2">
                {!isSignedIn ? (
                  <p className="text-xs text-slate-400">Sign in to manage blocked users.</p>
                ) : loadingBlocked ? (
                  <p className="text-xs text-slate-400">Loading...</p>
                ) : blockedUsers.length === 0 ? (
                  <p className="text-xs text-slate-400">You have not blocked anyone.</p>
                ) : (
                  blockedUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between bg-white/5 rounded-xl px-3 py-2"
                    >
                      <span className="text-xs font-semibold text-white">
                        {u.name} (@{u.handle})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch("/api/social/block", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              targetHandle: u.handle,
                              action: "unblock",
                            }),
                          });
                          setBlockedUsers((prev) => prev.filter((x) => x.id !== u.id));
                        }}
                        className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Unblock
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Follow & Invite Friends */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("invite")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Users className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Follow &amp; Invite Friends
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Find friends &amp; invite 3 new users for a free pet
                  </p>
                </div>
              </div>
              {openSection === "invite" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "invite" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 flex flex-wrap gap-2">
                <Link
                  href="/search"
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5 text-orange-400" />
                  Find Friends
                </Link>
                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share / Invite
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const url = `${window.location.origin}/auth?ref=${encodeURIComponent(handle)}`;
                    await navigator.clipboard?.writeText(url);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 2000);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedInvite ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedInvite ? "Copied ✓" : "Copy Link"}
                </button>
              </div>
            )}
          </div>

          {/* Device Permissions */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("permissions")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Shield className="w-4 h-4 text-sky-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Device Permissions
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Camera, Contacts, Location, Mic, Notifications, Photos
                  </p>
                </div>
              </div>
              {openSection === "permissions" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "permissions" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-2">
                {(
                  [
                    { key: "camera", label: "Camera", icon: Camera },
                    { key: "contacts", label: "Contacts", icon: Users },
                    { key: "location", label: "Location", icon: MapPin },
                    { key: "microphone", label: "Microphone", icon: Mic },
                    { key: "notifications", label: "Notifications", icon: Bell },
                    { key: "photos", label: "Photos & Videos", icon: ImageIcon },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between bg-white/5 rounded-xl px-3 py-2"
                    >
                      <span className="text-xs font-medium text-slate-200 inline-flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5 text-slate-400" />
                        {item.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => void requestDevicePerm(item.key)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-orange-300 capitalize cursor-pointer"
                      >
                        {perms[item.key]}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Orders & Payments */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("orders")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <CreditCard className="w-4 h-4 text-amber-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    Orders &amp; Payments
                  </p>
                  <p className="text-[11px] text-slate-400">
                    VIP membership &amp; pet purchase receipts
                  </p>
                </div>
              </div>
              {openSection === "orders" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "orders" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-2">
                {subPlan && (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 px-3 py-2 text-xs text-amber-200 font-semibold">
                    Active Pass: {subPlan.replace(/_/g, " ").toUpperCase()} ✓
                  </div>
                )}
                {!isSignedIn ? (
                  <p className="text-xs text-slate-400">Sign in to view your orders.</p>
                ) : loadingOrders ? (
                  <p className="text-xs text-slate-400">Loading orders...</p>
                ) : orders.length === 0 ? (
                  <p className="text-xs text-slate-400">No payment orders yet.</p>
                ) : (
                  orders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between bg-white/5 rounded-xl px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-white capitalize">
                          {o.pet_id || o.item_type.replace(/_/g, " ")}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(o.created_at).toLocaleDateString()} · {o.status}
                        </p>
                      </div>
                      <span className="font-bold text-amber-300">
                        ₹{Math.round(o.amount_paise / 100)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Help */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("help")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <HelpCircle className="w-4 h-4 text-teal-400" />
                <div>
                  <p className="text-sm font-semibold text-white">Help</p>
                  <p className="text-[11px] text-slate-400">
                    FAQs, FoxCoins guide &amp; support feedback
                  </p>
                </div>
              </div>
              {openSection === "help" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "help" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-2 text-xs text-slate-300">
                <p>
                  <strong>How do FoxCoins work?</strong> Complete full Focus
                  timer sessions (1 min = 1 FoxCoin 🪙) and spend them in the
                  Pet Store!
                </p>
                <p>
                  <strong>How do Invite Rewards work?</strong> Share your invite
                  link; when 3 brand-new users sign up via your link, claim 1
                  Normal Pet free.
                </p>
                <Link
                  href="/?desktop=1#feedback"
                  className="inline-flex items-center gap-1.5 text-orange-300 font-semibold underline"
                >
                  Send Feedback / Contact Support →
                </Link>
              </div>
            )}
          </div>

          {/* About (Privacy, Terms, App Updates, Open Source Libraries) */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection("about")}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Info className="w-4 h-4 text-indigo-400" />
                <div>
                  <p className="text-sm font-semibold text-white">About</p>
                  <p className="text-[11px] text-slate-400">
                    Privacy, Terms, App Updates &amp; Open Source Libraries
                  </p>
                </div>
              </div>
              {openSection === "about" ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>
            {openSection === "about" && (
              <div className="px-4 pb-4 pt-2 border-t border-white/10 space-y-2 text-xs">
                <Link
                  href="/privacy"
                  className="flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-emerald-400" />
                    Privacy Policy
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  href="/terms"
                  className="flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="w-3.5 h-3.5 text-sky-400" />
                    Terms of Use
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </Link>
                <Link
                  href="/refund-policy"
                  className="flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                    Refund Policy
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </Link>
                <Link
                  href="/cookie-policy"
                  className="flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Shield className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
                    Cookie Policy
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </Link>
                <Link
                  href="/unsubscribe"
                  className="flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200"
                >
                  <span className="inline-flex items-center gap-2">
                    <Info className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                    Email Unsubscribe
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                </Link>
                <button
                  type="button"
                  onClick={() => void handleCheckUpdate()}
                  className="w-full flex items-center justify-between bg-white/5 hover:bg-white/10 rounded-xl px-3 py-2 text-slate-200 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-orange-400" />
                    {updateMsg || `App Updates (${APP_VERSION})`}
                  </span>
                  <span className="text-[11px] text-orange-300 font-semibold">
                    Check
                  </span>
                </button>
                <div className="rounded-xl bg-white/5 px-3 py-2.5 text-[11px] text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-200 inline-flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-indigo-400" />
                    Open Source Libraries
                  </p>
                  <p>
                    Next.js · React · Tailwind CSS · Lucide Icons · Supabase JS
                    · Razorpay Checkout
                  </p>
                </div>
              </div>
            )}
          </div>

          <Link
            href="/?desktop=1"
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-white/5 transition"
          >
            <div className="flex items-center gap-3">
              <Globe className="w-4 h-4 text-emerald-400" />
              <div>
                <p className="text-sm font-semibold text-white">
                  Desktop Website Mode
                </p>
                <p className="text-[11px] text-slate-400">
                  View FoxPet AI Windows landing page
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400" />
          </Link>
        </div>

        {/* Bottom: Add Profile / Account & Log Out */}
        <div className="space-y-2.5 pt-2">
          <Link
            href="/auth?mode=signup"
            className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/15 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4 text-orange-400" />
            Add Profile / Create Account
          </Link>

          {isSignedIn && (
            <>
              <button
                type="button"
                onClick={async () => {
                  if (
                    !window.confirm(
                      "Permanently delete your FoxPet AI account and all associated data? This cannot be undone."
                    )
                  ) {
                    return;
                  }
                  const res = await fetch("/api/account/delete", {
                    method: "POST",
                  });
                  if (res.ok) {
                    window.location.href = "/";
                  } else {
                    alert("Could not delete account. Please try again.");
                  }
                }}
                className="w-full py-2.5 rounded-2xl bg-white/5 hover:bg-rose-500/15 border border-rose-500/30 text-rose-300 font-semibold text-xs inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                Delete Account &amp; Data
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full py-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Log Out
              </button>
            </>
          )}
        </div>
      </div>

      <MobileAppNav />
    </div>
  );
}
