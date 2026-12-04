"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  ArrowLeft,
  Loader2,
  MessageCircle,
  Search,
  Send,
  User,
} from "lucide-react";

type ThreadItem = {
  peerId: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  activePetId: string;
  lastMessage: string;
  lastSenderId: string;
  updatedAt: string;
  unreadCount: number;
};

type SearchUserItem = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  activePetId: string;
};

type ChatMessage = {
  id: string;
  senderId: string;
  senderHandle: string;
  text: string;
  createdAt: string;
  status?: "sending" | "sent" | "failed";
};

export default function MessagesClient({
  myUserId,
  myHandle,
  initialWithHandle,
  initialThreads,
  initialFriendIds,
}: {
  myUserId: string;
  myHandle: string;
  initialWithHandle: string | null;
  initialThreads: ThreadItem[];
  initialFriendIds: string[];
}) {
  const [threads, setThreads] = useState<ThreadItem[]>(initialThreads);
  const [tab, setTab] = useState<"primary" | "friends" | "unread">("primary");
  const [search, setSearch] = useState("");
  const [searchUsers, setSearchUsers] = useState<SearchUserItem[]>([]);
  const [activePeer, setActivePeer] = useState<{
    id?: string;
    handle: string;
    name: string;
    avatarUrl: string | null;
  } | null>(() => {
    if (!initialWithHandle) return null;
    const found = initialThreads.find(
      (t) => t.handle === initialWithHandle.toLowerCase()
    );
    return found
      ? {
          id: found.peerId,
          handle: found.handle,
          name: found.name,
          avatarUrl: found.avatarUrl,
        }
      : {
          handle: initialWithHandle.toLowerCase(),
          name: `@${initialWithHandle.toLowerCase()}`,
          avatarUrl: null,
        };
  });

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingChat, setLoadingChat] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const dmChannelRef = useRef<ReturnType<
    NonNullable<ReturnType<typeof createSupabaseBrowserClient>>["channel"]
  > | null>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const friendSet = useMemo(() => new Set(initialFriendIds), [initialFriendIds]);

  // Search users when typing in left search box
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchUsers([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/social/search?q=${encodeURIComponent(q)}`
        );
        const data = (await res.json()) as { users?: SearchUserItem[] };
        if (active && Array.isArray(data.users)) {
          setSearchUsers(data.users);
        }
      } catch {
        // ignore
      }
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search]);

  // Load & poll active conversation
  useEffect(() => {
    if (!activePeer) return;
    let active = true;
    setLoadingChat(true);

    const loadMessages = async (markRead: boolean) => {
      try {
        const res = await fetch(
          `/api/social/chat?with=${encodeURIComponent(activePeer.handle)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          messages?: ChatMessage[];
          peer?: {
            id?: string;
            handle: string;
            name: string;
            avatarUrl?: string | null;
          };
        };
        if (!active) return;
        if (Array.isArray(data.messages)) {
          setMessages((prev) => {
            const pending = prev.filter(
              (m) => m.status === "sending" || m.status === "failed"
            );
            return [
              ...data.messages!.map((m) => ({ ...m, status: "sent" as const })),
              ...pending,
            ];
          });
        }
        if (data.peer) {
          setActivePeer((curr) =>
            curr && curr.handle === data.peer?.handle
              ? {
                  id: data.peer.id ?? curr.id,
                  handle: data.peer.handle,
                  name: data.peer.name,
                  avatarUrl: data.peer.avatarUrl ?? curr.avatarUrl,
                }
              : curr
          );
        }
        if (markRead) {
          setThreads((prev) =>
            prev.map((t) =>
              t.handle === activePeer.handle ? { ...t, unreadCount: 0 } : t
            )
          );
          void fetch("/api/social/inbox", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ peerHandle: activePeer.handle }),
          });
        }
      } finally {
        if (active) setLoadingChat(false);
      }
    };

    void loadMessages(true);
    const timer = setInterval(() => {
      void loadMessages(true);
    }, 15000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [activePeer?.handle]);

  // Supabase Realtime (<100ms WebSocket Broadcast + Online/Typing Presence)
  useEffect(() => {
    setPeerOnline(false);
    setPeerTyping(false);
    if (!activePeer?.id) return;
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    const pairKey =
      myUserId < activePeer.id
        ? `${myUserId}__${activePeer.id}`
        : `${activePeer.id}__${myUserId}`;
    const channel = supabase.channel(`dm:${pairKey}`, {
      config: { presence: { key: myUserId } },
    });

    channel
      .on("broadcast", { event: "new_message" }, ({ payload }) => {
        const msg = payload as ChatMessage | undefined;
        if (!msg || !msg.id) return;
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, { ...msg, status: "sent" }];
        });
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<{
          userId: string;
          typing?: boolean;
        }>();
        const peerEntries = state[activePeer.id!] ?? [];
        setPeerOnline(peerEntries.length > 0);
        setPeerTyping(peerEntries.some((p) => Boolean(p.typing)));
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ userId: myUserId, typing: false });
        }
      });

    dmChannelRef.current = channel;
    return () => {
      dmChannelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [activePeer?.id, myUserId]);

  // Poll inbox threads every 6s
  useEffect(() => {
    let active = true;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/social/inbox", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { threads?: ThreadItem[] };
        if (active && Array.isArray(data.threads)) {
          setThreads(data.threads);
        }
      } catch {
        // ignore
      }
    }, 6000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeer) return;
    const text = draft.trim();
    if (!text) return;

    // 0ms Optimistic UI update
    const tempId = `opt-${Date.now()}`;
    const optimisticMsg: ChatMessage = {
      id: tempId,
      senderId: myUserId,
      senderHandle: myHandle,
      text,
      createdAt: new Date().toISOString(),
      status: "sending",
    };
    setSendError(null);
    setDraft("");
    setMessages((prev) => [...prev, optimisticMsg]);
    setThreads((prev) => {
      const existing = prev.find((t) => t.handle === activePeer.handle);
      const updated: ThreadItem = {
        peerId: existing?.peerId ?? activePeer.handle,
        handle: activePeer.handle,
        name: activePeer.name,
        avatarUrl: activePeer.avatarUrl,
        activePetId: existing?.activePetId ?? "fox",
        lastMessage: text,
        lastSenderId: myUserId,
        updatedAt: optimisticMsg.createdAt,
        unreadCount: 0,
      };
      return [updated, ...prev.filter((t) => t.handle !== activePeer.handle)];
    });

    await deliverMessage(tempId, activePeer.handle, text);
  };

  const deliverMessage = async (
    tempId: string,
    targetHandle: string,
    text: string
  ) => {
    try {
      const res = await fetch("/api/social/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetHandle, text }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        messages?: ChatMessage[];
        error?: string;
      };
      if (res.ok && Array.isArray(data.messages)) {
        const latest = data.messages[data.messages.length - 1];
        if (latest && dmChannelRef.current) {
          void dmChannelRef.current.send({
            type: "broadcast",
            event: "new_message",
            payload: latest,
          });
        }
        setMessages((prev) => {
          const failedMsgs = prev.filter((m) => m.status === "failed" && m.id !== tempId);
          return [
            ...data.messages!.map((m) => ({ ...m, status: "sent" as const })),
            ...failedMsgs,
          ];
        });
      } else {
        setSendError(data.error || "Message failed to deliver.");
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...m, status: "failed" } : m))
        );
      }
    } catch {
      setSendError("Network error while sending message.");
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...m, status: "failed" } : m))
      );
    }
  };

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^@+/, "");
    return threads.filter((t) => {
      if (tab === "friends" && !friendSet.has(t.peerId)) return false;
      if (tab === "unread" && t.unreadCount === 0) return false;
      if (!q) return true;
      return t.handle.includes(q) || t.name.toLowerCase().includes(q);
    });
  }, [threads, tab, friendSet, search]);

  const extraSearchUsers = useMemo(() => {
    const existingHandles = new Set(threads.map((t) => t.handle));
    return searchUsers.filter((u) => !existingHandles.has(u.handle));
  }, [searchUsers, threads]);

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  };

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 flex flex-col">
      <header className="h-14 border-b border-white/10 bg-[#0a0f1e]/95 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
          <span className="text-sm font-bold text-white">@{myHandle}</span>
        </div>
        <Link
          href="/profile"
          className="text-xs font-medium text-orange-300 hover:text-orange-200 transition"
        >
          My Profile
        </Link>
      </header>

      <div className="flex-1 flex overflow-hidden max-w-6xl w-full mx-auto border-x border-white/10">
        {/* Left Pane: Threads & Search */}
        <aside
          className={`${
            activePeer ? "hidden md:flex" : "flex"
          } w-full md:w-80 lg:w-96 flex-col border-r border-white/10 bg-[#0b1020] shrink-0`}
        >
          <div className="p-3 border-b border-white/10 space-y-3">
            <div className="flex items-center gap-1 text-xs font-semibold">
              {(["primary", "friends", "unread"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`flex-1 py-1.5 rounded-lg capitalize transition cursor-pointer ${
                    tab === t
                      ? "bg-white/10 text-white"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search friends or @username..."
                className="w-full rounded-xl bg-white/5 border border-white/10 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/50"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-white/5">
            {filteredThreads.map((t) => {
              const isSelected = activePeer?.handle === t.handle;
              return (
                <button
                  key={t.handle}
                  type="button"
                  onClick={() =>
                    setActivePeer({
                      handle: t.handle,
                      name: t.name,
                      avatarUrl: t.avatarUrl,
                    })
                  }
                  className={`w-full px-4 py-3 flex items-center gap-3 text-left transition cursor-pointer ${
                    isSelected ? "bg-white/10" : "hover:bg-white/5"
                  }`}
                >
                  <div className="w-11 h-11 rounded-full overflow-hidden bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                    {t.avatarUrl ? (
                      <img
                        src={t.avatarUrl}
                        alt={t.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-sm truncate ${
                          t.unreadCount > 0
                            ? "font-bold text-white"
                            : "font-semibold text-slate-200"
                        }`}
                      >
                        {t.name}
                      </p>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {formatTime(t.updatedAt)}
                      </span>
                    </div>
                    <p
                      className={`text-xs truncate mt-0.5 ${
                        t.unreadCount > 0
                          ? "font-semibold text-white"
                          : "text-slate-400"
                      }`}
                    >
                      {t.lastSenderId === myUserId ? "You: " : ""}
                      {t.lastMessage}
                    </p>
                  </div>
                  {t.unreadCount > 0 && (
                    <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 shrink-0" />
                  )}
                </button>
              );
            })}

            {extraSearchUsers.length > 0 && (
              <div className="pt-2">
                <p className="px-4 py-1.5 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                  People on FoxPet
                </p>
                {extraSearchUsers.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setActivePeer({
                        handle: u.handle,
                        name: u.name,
                        avatarUrl: u.avatarUrl,
                      })
                    }
                    className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 text-left transition cursor-pointer"
                  >
                    <div className="w-10 h-10 rounded-full overflow-hidden bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {u.name}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        @{u.handle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {filteredThreads.length === 0 && extraSearchUsers.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-400">
                No conversations yet. Search any @username above to start
                chatting!
              </div>
            )}
          </div>
        </aside>

        {/* Right Pane: Active Chat or Empty State */}
        <main
          className={`${
            activePeer ? "flex" : "hidden md:flex"
          } flex-1 flex-col bg-[#070b16]`}
        >
          {!activePeer ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
              <div className="w-20 h-20 rounded-full border-2 border-white/25 flex items-center justify-center mb-4">
                <MessageCircle className="w-9 h-9 text-slate-200" />
              </div>
              <h1 className="text-lg font-bold text-white">Your messages</h1>
              <p className="text-xs text-slate-400 mt-1 max-w-xs">
                Send private messages to a friend or companion buddy.
              </p>
              <button
                type="button"
                onClick={() => searchInputRef.current?.focus()}
                className="mt-4 px-5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-xs font-semibold text-white transition cursor-pointer"
              >
                Send message
              </button>
            </div>
          ) : (
            <>
              <div className="h-14 px-4 border-b border-white/10 flex items-center justify-between bg-[#0a0f1e]/80 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActivePeer(null)}
                    className="md:hidden text-slate-300 hover:text-white p-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="w-9 h-9 rounded-full overflow-hidden bg-slate-800 border border-white/10 flex items-center justify-center shrink-0">
                    {activePeer.avatarUrl ? (
                      <img
                        src={activePeer.avatarUrl}
                        alt={activePeer.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {activePeer.name}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                      <span>@{activePeer.handle}</span>
                      {peerTyping ? (
                        <span className="text-emerald-400 font-semibold animate-pulse">
                          · typing...
                        </span>
                      ) : peerOnline ? (
                        <span className="text-emerald-400 font-medium">
                          · ● Online
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/u/@${encodeURIComponent(activePeer.handle)}`}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 transition shrink-0"
                >
                  View Profile
                </Link>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {loadingChat && messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-5 h-5 text-orange-400 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500">
                    Say hello to @{activePeer.handle}!
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === myUserId;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                            isMine
                              ? "bg-indigo-600 text-white rounded-br-sm"
                              : "bg-white/10 text-slate-100 rounded-bl-sm"
                          }`}
                        >
                          <p>{m.text}</p>
                          <div
                            className={`text-[10px] mt-1 flex items-center gap-1.5 ${
                              isMine ? "text-indigo-200/80 justify-end" : "text-slate-400"
                            }`}
                          >
                            <span>{formatTime(m.createdAt)}</span>
                            {isMine && m.status === "sending" && (
                              <span>· Sending...</span>
                            )}
                            {isMine && m.status === "failed" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMessages((prev) =>
                                    prev.map((x) =>
                                      x.id === m.id ? { ...x, status: "sending" } : x
                                    )
                                  );
                                  void deliverMessage(
                                    m.id,
                                    activePeer.handle,
                                    m.text
                                  );
                                }}
                                className="text-rose-300 underline font-semibold cursor-pointer"
                              >
                                · Failed · Retry
                              </button>
                            )}
                            {isMine && (!m.status || m.status === "sent") && (
                              <span>· ✓</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {sendError && (
                <div className="px-4 py-1.5 bg-rose-500/15 border-t border-rose-500/30 text-[11px] text-rose-300 flex items-center justify-between">
                  <span>{sendError}</span>
                  <button
                    type="button"
                    onClick={() => setSendError(null)}
                    className="text-rose-200 underline cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-white/10 bg-[#0a0f1e]/80 flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (dmChannelRef.current) {
                      void dmChannelRef.current.track({
                        userId: myUserId,
                        typing: true,
                      });
                      if (typingTimeoutRef.current) {
                        clearTimeout(typingTimeoutRef.current);
                      }
                      typingTimeoutRef.current = setTimeout(() => {
                        void dmChannelRef.current?.track({
                          userId: myUserId,
                          typing: false,
                        });
                      }, 1800);
                    }
                  }}
                  placeholder={`Message @${activePeer.handle}...`}
                  className="flex-1 rounded-full bg-white/5 border border-white/10 px-4 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500/60"
                />
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="w-9 h-9 rounded-full bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 text-white flex items-center justify-center transition cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
