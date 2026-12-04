"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface SocialUser {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string;
  isMutual: boolean;
}

interface ChatMsg {
  id: string;
  senderId: string;
  senderHandle: string;
  text: string;
  createdAt: string;
}

export default function FriendsChatPanel({
  onCountsChange,
}: {
  onCountsChange?: (followers: number, following: number) => void;
}) {
  const [tab, setTab] = useState<"following" | "followers">("following");
  const [following, setFollowing] = useState<SocialUser[]>([]);
  const [followers, setFollowers] = useState<SocialUser[]>([]);
  const [addHandle, setAddHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Active 1-on-1 Chat
  const [chatPeer, setChatPeer] = useState<{
    handle: string;
    name: string;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [meId, setMeId] = useState<string>("");
  const [chatText, setChatText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadSocial = useCallback(async () => {
    try {
      const res = await fetch("/api/social/follow");
      if (!res.ok) return;
      const json = await res.json();
      if (json.ok) {
        setFollowing(json.following ?? []);
        setFollowers(json.followers ?? []);
        onCountsChange?.(json.followersCount ?? 0, json.followingCount ?? 0);
      }
    } catch {
      // ignore transient error
    }
  }, [onCountsChange]);

  const loadMessages = useCallback(async (handle: string) => {
    try {
      const res = await fetch(
        `/api/social/chat?with=${encodeURIComponent(handle)}`
      );
      if (!res.ok) return;
      const json = await res.json();
      if (json.ok) {
        setMeId(json.meId ?? "");
        setMessages(json.messages ?? []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadSocial();
    const onUpdated = () => void loadSocial();
    const onOpenChat = (e: Event) => {
      const detail = (e as CustomEvent<{ handle: string; name?: string }>)
        .detail;
      if (detail?.handle) {
        setChatPeer({
          handle: detail.handle,
          name: detail.name || `@${detail.handle}`,
        });
      }
    };
    window.addEventListener("foxpet-social-updated", onUpdated);
    window.addEventListener("foxpet-open-chat", onOpenChat);
    return () => {
      window.removeEventListener("foxpet-social-updated", onUpdated);
      window.removeEventListener("foxpet-open-chat", onOpenChat);
    };
  }, [loadSocial]);

  useEffect(() => {
    if (!chatPeer) return;
    void loadMessages(chatPeer.handle);
    const id = setInterval(() => {
      void loadMessages(chatPeer.handle);
    }, 3000);
    return () => clearInterval(id);
  }, [chatPeer, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleFollowToggle(
    handle: string,
    action: "follow" | "unfollow"
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/social/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetHandle: handle, action }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        await loadSocial();
        setAddHandle("");
        setNotice(
          action === "follow"
            ? json.isMutual
              ? `You and @${handle} are now Friends! 🤝`
              : `Following @${handle} ✓`
            : `Unfollowed @${handle}`
        );
      } else {
        setNotice(json.error || "Could not update follow status.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatPeer || !chatText.trim()) return;
    setSending(true);
    try {
      const res = await fetch("/api/social/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetHandle: chatPeer.handle,
          text: chatText.trim(),
        }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setMeId(json.meId ?? "");
        setMessages(json.messages ?? []);
        setChatText("");
      }
    } finally {
      setSending(false);
    }
  }

  const list = tab === "following" ? following : followers;
  const followingIds = new Set(following.map((u) => u.id));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Followers / Following / Add Friend */}
      <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-orange-400" />
            <h3 className="text-base font-bold text-white">
              Friends &amp; Follows
            </h3>
          </div>
          <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/10 text-xs">
            <button
              type="button"
              onClick={() => setTab("following")}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition ${
                tab === "following"
                  ? "bg-orange-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Following ({following.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("followers")}
              className={`px-3 py-1 rounded-lg font-semibold cursor-pointer transition ${
                tab === "followers"
                  ? "bg-orange-500 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Followers ({followers.length})
            </button>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (addHandle.trim()) {
              void handleFollowToggle(addHandle.trim(), "follow");
            }
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={addHandle}
            onChange={(e) => setAddHandle(e.target.value)}
            placeholder="Follow friend by @username..."
            className="flex-1 px-3.5 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-orange-400"
          />
          <button
            type="submit"
            disabled={busy}
            className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Follow
          </button>
        </form>

        {notice && (
          <div className="text-xs text-emerald-300 font-medium">{notice}</div>
        )}

        {list.length === 0 ? (
          <p className="text-xs text-slate-400 py-4">
            {tab === "following"
              ? "Not following anyone yet. Check Compatibility or enter a friend's @username above!"
              : "No followers yet — share your profile link to connect with friends!"}
          </p>
        ) : (
          <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            {list.map((u) => {
              const amFollowing = followingIds.has(u.id);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#0d1326] border border-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-orange-500/20 border border-orange-400/35 overflow-hidden flex items-center justify-center shrink-0">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs font-bold text-orange-300">
                          {u.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                        {u.name}
                        {u.isMutual && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px]">
                            Friend 🤝
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        @{u.handle}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setChatPeer({ handle: u.handle, name: u.name })
                      }
                      className="px-2.5 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Chat
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleFollowToggle(
                          u.handle,
                          amFollowing ? "unfollow" : "follow"
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer border ${
                        amFollowing
                          ? "bg-white/5 hover:bg-rose-500/15 border-white/15 text-slate-300 hover:text-rose-200"
                          : "bg-orange-500 text-slate-950 border-orange-400"
                      }`}
                    >
                      {amFollowing ? (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3" />
                          Following
                        </span>
                      ) : (
                        "Follow Back"
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Live 1-on-1 Chat Window */}
      <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6 flex flex-col justify-between min-h-[300px]">
        {!chatPeer ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center mb-3">
              <MessageCircle className="w-6 h-6 text-sky-300" />
            </div>
            <h3 className="text-sm font-bold text-white">
              Chat with Your Friends
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Click <strong>Chat</strong> next to any friend or inside your
              Compatibility Card to message them right here!
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <div className="text-sm font-bold text-white">
                  {chatPeer.name}
                </div>
                <div className="text-[11px] font-mono text-orange-300">
                  @{chatPeer.handle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatPeer(null)}
                className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto max-h-60 py-3 space-y-2 pr-1">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Say hi to @{chatPeer.handle}! 👋
                </p>
              ) : (
                messages.map((m) => {
                  const isMe = m.senderId === meId;
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-xs ${
                          isMe
                            ? "bg-orange-500 text-slate-950 font-medium"
                            : "bg-white/10 text-slate-100"
                        }`}
                      >
                        <div>{m.text}</div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            <form
              onSubmit={handleSendChat}
              className="pt-3 border-t border-white/10 flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={`Message @${chatPeer.handle}...`}
                maxLength={500}
                className="flex-1 px-3.5 py-2 rounded-xl bg-[#090d1a] border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={sending || !chatText.trim()}
                className="px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
