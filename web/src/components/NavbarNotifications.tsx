"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, User, UserPlus } from "lucide-react";
import { showLocalPushNotification } from "@/components/PwaManager";

type NotificationItem = {
  id: string;
  type: "follow" | "message";
  actorId: string;
  actorHandle: string;
  actorName: string;
  actorAvatarUrl: string | null;
  text: string;
  createdAt: string;
  read: boolean;
};

export default function NavbarNotifications({
  initialSignedIn,
}: {
  initialSignedIn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [toast, setToast] = useState<NotificationItem | null>(null);
  const prevUnreadRef = useRef<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!initialSignedIn) return;
    let active = true;

    const poll = async () => {
      try {
        const res = await fetch("/api/social/notifications", {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          unreadCount?: number;
          notifications?: NotificationItem[];
        };
        if (!active) return;
        const nextUnread = data.unreadCount ?? 0;
        const nextItems = Array.isArray(data.notifications)
          ? data.notifications
          : [];
        if (
          prevUnreadRef.current !== null &&
          nextUnread > prevUnreadRef.current
        ) {
          const newest = nextItems.find((n) => !n.read);
          if (newest) {
            setToast(newest);
            void showLocalPushNotification(
              "New follower on FoxPet AI!",
              `@${newest.actorHandle} ${newest.text}`,
              `/u/@${encodeURIComponent(newest.actorHandle)}`
            );
            setTimeout(() => {
              setToast((curr) => (curr?.id === newest.id ? null : curr));
            }, 5000);
          }
        }
        prevUnreadRef.current = nextUnread;
        setUnread(nextUnread);
        setItems(nextItems);
      } catch {
        // ignore transient errors
      }
    };

    const initialTimer = setTimeout(() => {
      if (!document.hidden) void poll();
    }, 1400);
    const timer = setInterval(() => {
      if (!document.hidden) void poll();
    }, 25000);
    const onVisibility = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [initialSignedIn]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen && unread > 0) {
      setUnread(0);
      prevUnreadRef.current = 0;
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      void fetch("/api/social/notifications", { method: "POST" });
    }
  };

  if (!initialSignedIn) return null;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        title="Notifications"
        aria-label="Notifications"
        className="relative w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 hover:border-orange-400/50 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-slate-950 text-[10px] font-extrabold flex items-center justify-center shadow-lg">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 sm:absolute sm:inset-auto sm:right-0 sm:mt-2 sm:w-80 max-h-[70vh] sm:max-h-96 rounded-2xl bg-[#0d1324] border border-white/15 shadow-2xl overflow-hidden z-50 flex flex-col">
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <span className="text-xs font-bold text-white">Notifications</span>
            <span className="text-[11px] text-slate-400">
              {items.length} recent
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {items.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                No notifications yet.
              </div>
            ) : (
              items.map((n) => (
                <Link
                  key={n.id}
                  href={`/u/@${encodeURIComponent(n.actorHandle)}`}
                  onClick={() => setOpen(false)}
                  className="px-4 py-3 flex items-center gap-3 hover:bg-white/5 transition"
                >
                  <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                    {n.actorAvatarUrl ? (
                      <img
                        src={n.actorAvatarUrl}
                        alt={n.actorName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-slate-200 leading-snug">
                      <span className="font-bold text-white">
                        @{n.actorHandle}
                      </span>{" "}
                      {n.text}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {new Date(n.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <UserPlus className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                </Link>
              ))
            )}
          </div>
        </div>
      )}

      {toast && (
        <Link
          href={`/u/@${encodeURIComponent(toast.actorHandle)}`}
          onClick={() => setToast(null)}
          className="fixed bottom-20 right-5 z-50 max-w-xs rounded-2xl bg-[#11172a] border border-sky-500/40 px-4 py-3 shadow-2xl flex items-start gap-3 hover:border-sky-400 transition"
        >
          <div className="w-8 h-8 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
            <UserPlus className="w-4 h-4 text-sky-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              New follower!
            </p>
            <p className="text-xs text-slate-300 truncate mt-0.5">
              @{toast.actorHandle} {toast.text}
            </p>
          </div>
        </Link>
      )}
    </div>
  );
}
