"use client";

import { useEffect, useState } from "react";
import { Bell, Download, RefreshCw, X } from "lucide-react";

export const APP_VERSION = "2.2.0";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export async function showLocalPushNotification(
  title: string,
  body: string,
  url = "/focus"
): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) return;
  if (Notification.permission !== "granted") return;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, {
          body,
          icon: "/icon.png",
          badge: "/icon.png",
          data: { url },
        });
        return;
      }
    }
    const n = new Notification(title, { body, icon: "/icon.png" });
    n.onclick = () => {
      window.focus();
      window.location.href = url;
    };
  } catch {
    // ignore unsupported environments
  }
}

export default function PwaManager() {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | "unsupported">("default");
  const [updateWaiting, setUpdateWaiting] = useState<ServiceWorker | null>(null);
  const [versionUpdated, setVersionUpdated] = useState(false);

  useEffect(() => {
    try {
      const prevVer = localStorage.getItem("foxpet_app_version");
      if (prevVer && prevVer !== APP_VERSION) {
        setVersionUpdated(true);
      }
      localStorage.setItem("foxpet_app_version", APP_VERSION);
    } catch {
      // ignore storage errors
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          if (reg.waiting) {
            setUpdateWaiting(reg.waiting);
          }
          reg.addEventListener("updatefound", () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener("statechange", () => {
              if (
                installing.state === "installed" &&
                navigator.serviceWorker.controller
              ) {
                setUpdateWaiting(installing);
              }
            });
          });
        })
        .catch(() => null);
    }

    if ("Notification" in window) {
      setNotifPerm(Notification.permission);
    } else {
      setNotifPerm("unsupported");
    }

    // Capture ?ref=handle invite links and auto-attribute on first signup/login
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get("ref")?.trim().replace(/^@+/, "").toLowerCase();
    if (refParam) {
      try {
        localStorage.setItem("foxpet_ref", refParam);
      } catch {
        // ignore storage errors
      }
    }
    try {
      const pendingRef = localStorage.getItem("foxpet_ref");
      if (pendingRef) {
        fetch("/api/profile/referral", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "apply", referrerHandle: pendingRef }),
        })
          .then((res) => {
            // Clear pendingRef once processed (whether credited or rejected as existing user)
            if (res.status !== 401) {
              localStorage.removeItem("foxpet_ref");
            }
          })
          .catch(() => null);
      }
    } catch {
      // ignore storage errors
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  const handleEnableNotifs = async () => {
    if (!("Notification" in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") {
      await showLocalPushNotification(
        "FoxPet AI Alerts Enabled 🔥",
        "You'll get instant alerts for new DMs, followers, and daily streak reminders!",
        "/focus"
      );
    }
  };

  const handleApplyUpdate = () => {
    if (updateWaiting) {
      updateWaiting.postMessage({ type: "SKIP_WAITING" });
    }
    setVersionUpdated(false);
    setUpdateWaiting(null);
    window.location.reload();
  };

  const showUpdateBanner = Boolean(updateWaiting) || versionUpdated;
  const showInstallBanner =
    !dismissed && (Boolean(installPrompt) || notifPerm === "default");

  if (!showUpdateBanner && !showInstallBanner) {
    return null;
  }

  return (
    <>
      {showUpdateBanner && (
        <div className="fixed top-3 inset-x-3 sm:left-auto sm:right-4 sm:max-w-sm z-50 rounded-2xl bg-gradient-to-r from-indigo-600 to-orange-500 p-[1px] shadow-2xl">
          <div className="rounded-2xl bg-[#0d1324] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">
                FoxPet AI Updated ({APP_VERSION}) 🚀
              </p>
              <p className="text-[11px] text-slate-300 truncate">
                New mobile dashboard, 1m=1 coin fix &amp; 2-6 col store ready!
              </p>
            </div>
            <button
              type="button"
              onClick={handleApplyUpdate}
              className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Update
            </button>
          </div>
        </div>
      )}

      {showInstallBanner && (
        <div className="md:hidden fixed bottom-20 left-4 z-40 max-w-xs rounded-2xl bg-[#11172a]/95 backdrop-blur-md border border-white/15 px-3.5 py-2.5 shadow-2xl flex items-center gap-3">
          <img src="/icon.png" alt="FoxPet" className="w-8 h-8 rounded-lg shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-white truncate">FoxPet Mobile App</p>
            <div className="flex items-center gap-2 mt-1">
              {installPrompt && (
                <button
                  type="button"
                  onClick={handleInstall}
                  className="px-2.5 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-[11px] font-bold text-slate-950 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  Install
                </button>
              )}
              {notifPerm === "default" && (
                <button
                  type="button"
                  onClick={handleEnableNotifs}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Bell className="w-3 h-3 text-orange-400" />
                  Alerts
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss"
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
