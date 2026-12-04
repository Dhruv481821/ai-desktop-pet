"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Flame, Loader2, Search, User, X } from "lucide-react";

type SearchUserResult = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  activePetId: string;
  bio: string;
  streak: number;
};

export default function NavbarSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<SearchUserResult[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/social/search?q=${encodeURIComponent(query.trim())}`
        );
        const data = (await res.json()) as { users?: SearchUserResult[] };
        if (active && Array.isArray(data.users)) {
          setResults(data.users);
        }
      } catch {
        // ignore transient errors
      } finally {
        if (active) setLoading(false);
      }
    }, 160);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  const openProfile = (handle: string) => {
    setOpen(false);
    router.push(`/u/@${encodeURIComponent(handle)}`);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Search users by @username"
        aria-label="Search users"
        className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 border border-white/15 hover:border-orange-400/50 text-slate-200 hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
      >
        <Search className="w-4 h-4" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#0d1324] border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10">
              <Search className="w-4 h-4 text-orange-400 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search @username or name to view profile..."
                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-500 focus:outline-none"
              />
              {loading && (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin shrink-0" />
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
              {results.length === 0 && !loading ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  No users found for &ldquo;{query}&rdquo;
                </div>
              ) : (
                results.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => openProfile(u.handle)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/5 transition text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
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
                          {u.bio ? ` · ${u.bio}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {u.streak > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 border border-orange-500/30">
                          <Flame className="w-3 h-3" />
                          {u.streak}d
                        </span>
                      )}
                      <span className="text-xs font-medium text-orange-300">
                        View Profile →
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
