"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Loader2, Search, Sparkles, User } from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";

type SearchUserResult = {
  id: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  activePetId: string;
  bio: string;
  streak: number;
};

export default function SearchPageClient() {
  const [tab, setTab] = useState<"users" | "pets">("users");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<SearchUserResult[]>([]);

  useEffect(() => {
    if (tab !== "users") return;
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/social/search?q=${encodeURIComponent(query.trim())}`
        );
        const data = (await res.json()) as { users?: SearchUserResult[] };
        if (active && Array.isArray(data.users)) {
          setUsers(data.users);
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, tab]);

  const filteredPets = FALLBACK_PET_CATALOG.filter((p) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.rarity.toLowerCase().includes(q) ||
      p.tagline.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#070b16] text-slate-100 pb-24 px-4 pt-5 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.12),_transparent_55%)]">
      <div className="max-w-2xl mx-auto space-y-4">
        <h1 className="text-xl font-extrabold text-white">Search</h1>

        <div className="relative">
          <Search className="w-4 h-4 text-orange-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === "users"
                ? "Search @username or name to view profile..."
                : "Search 45+ companions..."
            }
            className="w-full rounded-2xl bg-[#11172a] border border-white/15 pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-500/60"
          />
          {loading && tab === "users" && (
            <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === "users"
                ? "bg-orange-500 text-slate-950"
                : "bg-[#11172a] text-slate-300 border border-white/10"
            }`}
          >
            People
          </button>
          <button
            type="button"
            onClick={() => setTab("pets")}
            className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === "pets"
                ? "bg-orange-500 text-slate-950"
                : "bg-[#11172a] text-slate-300 border border-white/10"
            }`}
          >
            Pets ({filteredPets.length})
          </button>
        </div>

        {tab === "users" ? (
          <div className="space-y-2.5">
            {users.length === 0 && !loading ? (
              <div className="rounded-2xl bg-[#11172a] border border-white/10 p-8 text-center text-xs text-slate-400">
                No users found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              users.map((u) => (
                <Link
                  key={u.id}
                  href={`/u/@${encodeURIComponent(u.handle)}`}
                  className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-orange-400/40 p-3.5 flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                      {u.avatarUrl ? (
                        <img
                          src={u.avatarUrl}
                          alt={u.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-5 h-5 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">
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
                    <span className="text-xs font-semibold text-orange-300">
                      Profile →
                    </span>
                  </div>
                </Link>
              ))
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filteredPets.map((pet) => (
              <Link
                key={pet.id}
                href="/#store"
                className="rounded-2xl bg-[#11172a] border border-white/10 hover:border-orange-400/40 p-3 flex flex-col items-center text-center transition"
              >
                <img
                  src={pet.preview_image_url || "/assets/fox.png"}
                  alt={pet.name}
                  className="w-16 h-16 object-contain"
                />
                <p className="text-xs font-bold text-white mt-2 truncate max-w-full">
                  {pet.name}
                </p>
                <span className="text-[10px] text-orange-300 inline-flex items-center gap-1 mt-0.5 capitalize">
                  <Sparkles className="w-2.5 h-2.5" />
                  {pet.rarity.replace("_", " ")} ·{" "}
                  {pet.is_free ? "FREE" : `₹${pet.price_inr}`}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      <MobileAppNav />
    </div>
  );
}
