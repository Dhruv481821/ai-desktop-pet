"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Loader2, Search, User, X } from "lucide-react";

type FollowUser = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string;
  isMutual: boolean;
};

export default function FollowListModal({
  mode,
  onClose,
  onCountsChange,
}: {
  mode: "followers" | "following" | null;
  onClose: () => void;
  onCountsChange?: (followersCount: number, followingCount: number) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [followers, setFollowers] = useState<FollowUser[]>([]);
  const [following, setFollowing] = useState<FollowUser[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    let active = true;
    setLoading(true);
    setSearch("");

    fetch("/api/social/follow", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data?.ok) return;
        setFollowers(data.followers ?? []);
        setFollowing(data.following ?? []);
        onCountsChange?.(
          data.followersCount ?? (data.followers?.length ?? 0),
          data.followingCount ?? (data.following?.length ?? 0)
        );
      })
      .catch(() => null)
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [mode, onCountsChange]);

  const followingIds = useMemo(
    () => new Set(following.map((u) => u.id)),
    [following]
  );

  const items = useMemo(() => {
    const base = mode === "followers" ? followers : following;
    const q = search.trim().toLowerCase().replace(/^@+/, "");
    if (!q) return base;
    return base.filter(
      (u) => u.handle.includes(q) || u.name.toLowerCase().includes(q)
    );
  }, [mode, followers, following, search]);

  if (!mode) return null;

  const handleAction = async (
    user: FollowUser,
    action: "follow" | "unfollow" | "remove_follower"
  ) => {
    setBusyId(user.id);
    try {
      const res = await fetch("/api/social/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetHandle: user.handle, action }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        if (action === "follow") {
          setFollowing((prev) =>
            prev.some((u) => u.id === user.id) ? prev : [...prev, user]
          );
        } else if (action === "unfollow") {
          setFollowing((prev) => prev.filter((u) => u.id !== user.id));
        } else if (action === "remove_follower") {
          setFollowers((prev) => prev.filter((u) => u.id !== user.id));
        }
        onCountsChange?.(
          json.followersCount ?? followers.length,
          json.followingCount ?? following.length
        );
        window.dispatchEvent(new Event("foxpet-social-updated"));
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#181b26] border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative h-12 px-4 border-b border-white/10 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute left-3 p-1.5 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <h2 className="text-sm font-bold text-white capitalize">{mode}</h2>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-white/5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full rounded-xl bg-white/10 border border-white/5 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-white/20"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-1">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="w-5 h-5 text-orange-400 animate-spin" />
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              {search.trim()
                ? "No matching users found."
                : mode === "followers"
                  ? "No followers yet."
                  : "You are not following anyone yet."}
            </div>
          ) : (
            items.map((u) => {
              const alreadyFollowing = followingIds.has(u.id);
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className="py-2 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Link
                      href={`/u/@${encodeURIComponent(u.handle)}`}
                      onClick={onClose}
                      className="w-11 h-11 rounded-full overflow-hidden bg-slate-700 border border-white/10 flex items-center justify-center shrink-0"
                    >
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-slate-300" />
                      )}
                    </Link>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Link
                          href={`/u/@${encodeURIComponent(u.handle)}`}
                          onClick={onClose}
                          className="text-xs font-bold text-white hover:underline truncate"
                        >
                          {u.handle}
                        </Link>
                        {mode === "followers" && !alreadyFollowing && (
                          <>
                            <span className="text-slate-500 text-xs">·</span>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(u, "follow")}
                              className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer disabled:opacity-50"
                            >
                              Follow
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        {u.name}
                      </p>
                    </div>
                  </div>

                  {mode === "followers" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(u, "remove_follower")}
                      className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isBusy ? "..." : "Remove"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAction(u, "unfollow")}
                      className="px-4 py-1.5 rounded-lg bg-white/10 hover:bg-rose-500/20 hover:text-rose-300 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {isBusy ? "..." : "Following"}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
