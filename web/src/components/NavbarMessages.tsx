"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { showLocalPushNotification } from "@/components/PwaManager";

type InboxThreadSummary = {
  peerId: string;
  handle: string;
  name: string;
  lastMessage: string;
  unreadCount: number;
};

export default function NavbarMessages({
  initialSignedIn,
}: {
  initialSignedIn: boolean;
}) {
  const [unread, setUnread] = useState(0);
  const [toast, setToast] = useState<InboxThreadSummary | null>(null);
  const prevUnreadRef = useRef<number | null>(null);

  useEffect(() => {
    if (!initialSignedIn) return;
    let active = true;

    const pollInbox = async () => {
      try {
        const res = await fetch("/api/social/inbox", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          totalUnread?: number;
          threads?: InboxThreadSummary[];
        };
        if (!active) return;
        const nextUnread = data.totalUnread ?? 0;
        if (
          prevUnreadRef.current !== null &&
          nextUnread > prevUnreadRef.current
        ) {
          const newest = (data.threads ?? []).find((t) => t.unreadCount > 0);
          if (newest) {
            setToast(newest);
            void showLocalPushNotification(
              `New message from ${newest.name}`,
              newest.lastMessage,
              `/messages?with=${encodeURIComponent(newest.handle)}`
            );
            setTimeout(() => {
              setToast((curr) =>
                curr?.peerId === newest.peerId ? null : curr
              );
            }, 5000);
          }
        }
        prevUnreadRef.current = nextUnread;
        setUnread(nextUnread);
      } catch {
        // ignore transient network error
      }
    };

    const initialTimer = setTimeout(() => {
      if (!document.hidden) void pollInbox();
    }, 1200);
    const timer = setInterval(() => {
      if (!document.hidden) void pollInbox();
    }, 25000);
    const onVisibility = () => {
      if (!document.hidden) void pollInbox();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      active = false;
      clearTimeout(initialTimer);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [initialSignedIn]);

  return (
    <>
      <Link
        href={initialSignedIn ? "/messages" : "/auth?next=/messages"}
        prefetch={true}
        title="Messages"
        aria-label="Messages"
        className="relative w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 hover:border-orange-400/50 text-slate-200 hover:text-white flex items-center justify-center transition shrink-0"
      >
        <MessageCircle className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-lg">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Link>

      {toast && (
        <Link
          href={`/messages?with=${encodeURIComponent(toast.handle)}`}
          onClick={() => setToast(null)}
          className="fixed bottom-5 right-5 z-50 max-w-xs rounded-2xl bg-[#11172a] border border-orange-500/40 px-4 py-3 shadow-2xl flex items-start gap-3 hover:border-orange-400 transition"
        >
          <div className="w-8 h-8 rounded-full bg-orange-500/20 border border-orange-400/40 flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4 text-orange-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-white truncate">
              New message from {toast.name}
            </p>
            <p className="text-xs text-slate-300 truncate mt-0.5">
              {toast.lastMessage}
            </p>
          </div>
        </Link>
      )}
    </>
  );
}
