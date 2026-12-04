"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Crown,
  Gift,
  Plus,
  Shield,
  Sparkles,
  Trash2,
} from "lucide-react";
import { RARITY_META, type PetCatalogItem, type PetRarity } from "@/lib/pets";

interface AdminStats {
  totalPets: number;
  totalUnlocks: number;
  activeVipCount: number;
  totalRevenueInr: number;
  promoClaimCount: number;
}

interface PromoClaimRow {
  user_id: string;
  pet_id: string;
  claim_number: number;
  claimed_at: string;
}

interface OrderRow {
  id: string;
  user_id: string;
  item_type: string;
  pet_id: string | null;
  amount_paise: number;
  status: string;
  created_at: string;
}

interface FeedbackRow {
  id: string;
  name: string;
  email: string | null;
  category: string;
  message: string;
  created_at: string;
}

interface AdminDashboardClientProps {
  adminName: string;
  isHeadAdmin: boolean;
  initialDelegatedAdmins: string[];
  stats: AdminStats;
  initialPets: PetCatalogItem[];
  promoClaims: PromoClaimRow[];
  recentOrders: OrderRow[];
  feedbackList: FeedbackRow[];
}

export default function AdminDashboardClient({
  adminName,
  isHeadAdmin,
  initialDelegatedAdmins,
  stats,
  initialPets,
  promoClaims,
  recentOrders,
  feedbackList,
}: AdminDashboardClientProps) {
  const [pets, setPets] = useState<PetCatalogItem[]>(initialPets);
  const [delegatedAdmins, setDelegatedAdmins] = useState<string[]>(
    initialDelegatedAdmins
  );
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [formId, setFormId] = useState("");
  const [formName, setFormName] = useState("");
  const [formTagline, setFormTagline] = useState("");
  const [formRarity, setFormRarity] = useState<PetRarity>("normal");
  const [formPrice, setFormPrice] = useState(69);
  const [formImage, setFormImage] = useState("");
  const [formSort, setFormSort] = useState(50);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [giftEmail, setGiftEmail] = useState("");
  const [giftType, setGiftType] = useState<"pet" | "vip_monthly" | "vip_yearly">("pet");
  const [giftPetId, setGiftPetId] = useState(initialPets[0]?.id ?? "panda");

  async function handleSavePet(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/pets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: formId,
          name: formName,
          tagline: formTagline,
          rarity: formRarity,
          price_inr: formRarity === "free" ? 0 : formPrice,
          preview_image_url: formImage.trim() || null,
          sort_order: formSort,
          is_active: true,
        }),
      });
      const json = await res.json();
      if (res.ok && json.pet) {
        setPets((prev) => {
          const filtered = prev.filter((p) => p.id !== json.pet.id);
          return [...filtered, json.pet].sort((a, b) => a.sort_order - b.sort_order);
        });
        setNotice(`Saved "${json.pet.name}" (${json.pet.id})!`);
        setFormId("");
        setFormName("");
        setFormTagline("");
        setFormImage("");
      } else {
        setNotice(json.error || "Failed to save pet.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeletePet(id: string) {
    if (!confirm(`Delete "${id}" from catalog?`)) return;
    const res = await fetch(`/api/admin/pets?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPets((prev) => prev.filter((p) => p.id !== id));
      setNotice(`Deleted "${id}".`);
    }
  }

  function loadPetIntoForm(pet: PetCatalogItem) {
    setFormId(pet.id);
    setFormName(pet.name);
    setFormTagline(pet.tagline);
    setFormRarity(pet.rarity);
    setFormPrice(pet.price_inr);
    setFormImage(pet.preview_image_url ?? "");
    setFormSort(pet.sort_order);
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/grant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: giftEmail,
          grantType: giftType,
          petId: giftType === "pet" ? giftPetId : undefined,
        }),
      });
      const json = await res.json();
      setNotice(json.message || json.error || "Done");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 px-4 py-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/profile"
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Profile
            </Link>
            <span className="text-slate-600">/</span>
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-300">
              <Shield className="w-4 h-4" />
              FoxPet AI Admin Handle
            </span>
          </div>
          <span className="text-xs text-slate-400 inline-flex items-center gap-2">
            Signed in as <strong className="text-white">{adminName}</strong>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-semibold">
              {isHeadAdmin ? "Head Admin" : "Admin"}
            </span>
          </span>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
          {[
            { label: "Catalog Pets", value: pets.length },
            { label: "Total Unlocks", value: stats.totalUnlocks },
            { label: "Active VIP", value: stats.activeVipCount },
            { label: "Paid Revenue", value: `₹${stats.totalRevenueInr}` },
            { label: "First-100 Promo", value: `${stats.promoClaimCount}/100` },
          ].map((k) => (
            <div
              key={k.label}
              className="rounded-2xl bg-[#11172a] border border-white/10 p-4"
            >
              <div className="text-xs text-slate-400">{k.label}</div>
              <div className="text-2xl font-bold text-white mt-1">{k.value}</div>
            </div>
          ))}
        </div>

        {notice && (
          <div className="p-3.5 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-xs">
            {notice}
          </div>
        )}

        <div className="grid lg:grid-cols-[1.2fr_0.8fr] gap-6">
          {/* Add / Update Animal Form */}
          <form
            onSubmit={handleSavePet}
            className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <Plus className="w-4 h-4 text-orange-400" />
              Add or Update Animal in Catalog
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                required
                value={formId}
                onChange={(e) => setFormId(e.target.value)}
                placeholder="Slug ID (e.g. snow-leopard)"
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
              />
              <input
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Display Name (e.g. Snow Leopard)"
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
              />
            </div>
            <input
              required
              value={formTagline}
              onChange={(e) => setFormTagline(e.target.value)}
              placeholder="Short personality tagline"
              className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
            />
            <div className="grid sm:grid-cols-3 gap-3">
              <select
                value={formRarity}
                onChange={(e) => {
                  const r = e.target.value as PetRarity;
                  setFormRarity(r);
                  if (r === "free") setFormPrice(0);
                  if (r === "normal" && formPrice < 69) setFormPrice(69);
                  if (r === "rare" && formPrice < 300) setFormPrice(349);
                  if (r === "super_rare" && formPrice < 400) setFormPrice(499);
                }}
                className="px-3 py-2 rounded-xl bg-[#0d1326] border border-white/15 text-xs text-white"
              >
                <option value="free">Free Starter (₹0)</option>
                <option value="normal">Normal (₹69+)</option>
                <option value="rare">Rare (₹300+)</option>
                <option value="super_rare">Super Rare (₹400+)</option>
              </select>
              <input
                type="number"
                min={0}
                value={formRarity === "free" ? 0 : formPrice}
                onChange={(e) => setFormPrice(Number(e.target.value))}
                placeholder="Price INR"
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
              />
              <input
                type="number"
                value={formSort}
                onChange={(e) => setFormSort(Number(e.target.value))}
                placeholder="Sort order"
                className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
              />
            </div>
            <input
              value={formImage}
              onChange={(e) => setFormImage(e.target.value)}
              placeholder="Image URL (leave empty if artwork not uploaded yet)"
              className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-60"
            >
              {busy ? "Saving..." : "Save Pet to Live Catalog"}
            </button>
          </form>

          {/* Manual Gift / Grant Tool */}
          <form
            onSubmit={handleGrant}
            className="rounded-3xl bg-[#11172a] border border-white/10 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2 text-base font-bold text-white">
              <Gift className="w-4 h-4 text-emerald-400" />
              Grant Pet or VIP Pass to User
            </div>
            <p className="text-xs text-slate-400">
              Manually unlock any pet or VIP subscription for a user by email.
            </p>
            <input
              type="email"
              required
              value={giftEmail}
              onChange={(e) => setGiftEmail(e.target.value)}
              placeholder="user@example.com"
              className="w-full px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
            />
            <select
              value={giftType}
              onChange={(e) =>
                setGiftType(e.target.value as "pet" | "vip_monthly" | "vip_yearly")
              }
              className="w-full px-3 py-2 rounded-xl bg-[#0d1326] border border-white/15 text-xs text-white"
            >
              <option value="pet">Single Pet Unlock</option>
              <option value="vip_monthly">VIP Monthly Pass (30 days)</option>
              <option value="vip_yearly">VIP Yearly Pass (365 days)</option>
            </select>
            {giftType === "pet" && (
              <select
                value={giftPetId}
                onChange={(e) => setGiftPetId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0d1326] border border-white/15 text-xs text-white"
              >
                {pets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.rarity} · ₹{p.price_inr})
                  </option>
                ))}
              </select>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-60"
            >
              Grant Access Now
            </button>
          </form>
        </div>

        {/* Manage Admins (Head Admin Only) */}
        {isHeadAdmin && (
          <div className="rounded-3xl bg-[#11172a] border border-amber-400/25 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <Shield className="w-4 h-4 text-amber-400" />
                Manage Admin Access (Head Admin Only)
              </div>
              <span className="text-xs text-slate-400">
                Only you can add or remove admins
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newAdminEmail.trim()) return;
                setBusy(true);
                setNotice(null);
                try {
                  const res = await fetch("/api/admin/roles", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      action: "add",
                      email: newAdminEmail.trim(),
                    }),
                  });
                  const json = await res.json();
                  if (res.ok && Array.isArray(json.delegatedAdmins)) {
                    setDelegatedAdmins(json.delegatedAdmins);
                    setNewAdminEmail("");
                    setNotice("Admin access granted ✓");
                  } else {
                    setNotice(json.error || "Could not add admin.");
                  }
                } finally {
                  setBusy(false);
                }
              }}
              className="flex flex-wrap gap-2.5"
            >
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="Enter user email to make Admin..."
                className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-white/5 border border-white/15 text-xs text-white"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-60"
              >
                Add Admin
              </button>
            </form>

            {delegatedAdmins.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {delegatedAdmins.map((email) => (
                  <div
                    key={email}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs text-slate-200"
                  >
                    <span>{email}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        setBusy(true);
                        const res = await fetch("/api/admin/roles", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "remove", email }),
                        });
                        const json = await res.json();
                        if (res.ok && Array.isArray(json.delegatedAdmins)) {
                          setDelegatedAdmins(json.delegatedAdmins);
                          setNotice("Admin access removed.");
                        }
                        setBusy(false);
                      }}
                      className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      title="Revoke admin"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Catalog Table (Scrollable) */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <h2 className="text-base font-bold text-white mb-4">
            Live Pet Catalog ({pets.length})
          </h2>
          <div className="overflow-x-auto max-h-96 overflow-y-auto pr-1">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-white/10 sticky top-0 bg-[#11172a] z-10">
                <tr>
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Rarity</th>
                  <th className="py-2 pr-3">Price</th>
                  <th className="py-2 pr-3">Artwork</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {pets.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">{p.id}</td>
                    <td className="py-2.5 pr-3 font-semibold text-white">{p.name}</td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] ${RARITY_META[p.rarity].badgeClass}`}
                      >
                        {RARITY_META[p.rarity].label}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">₹{p.price_inr}</td>
                    <td className="py-2.5 pr-3 text-slate-400">
                      {p.preview_image_url ? (
                        <span className="text-emerald-300">Ready</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <Sparkles className="w-3 h-3" /> Pending
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 flex items-center gap-2">
                      <button
                        onClick={() => loadPetIntoForm(p)}
                        className="text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDeletePet(p.id)}
                        className="text-rose-400 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Promo Claims & Orders */}
        <div className="grid md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
              <Crown className="w-4 h-4 text-emerald-400" />
              First-100 Promo Claims ({promoClaims.length})
            </h2>
            {promoClaims.length === 0 ? (
              <p className="text-xs text-slate-400">No claims yet.</p>
            ) : (
              <div className="space-y-2 text-xs max-h-80 overflow-y-auto pr-1">
                {promoClaims.map((c) => (
                  <div
                    key={c.user_id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/5"
                  >
                    <span>
                      <strong>#{c.claim_number}</strong> · {c.pet_id}
                    </span>
                    <span className="font-mono text-slate-400">
                      {c.user_id.slice(0, 8)}...
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
            <h2 className="text-base font-bold text-white mb-3">
              Recent Payment Orders ({recentOrders.length})
            </h2>
            {recentOrders.length === 0 ? (
              <p className="text-xs text-slate-400">No payment orders yet.</p>
            ) : (
              <div className="space-y-2 text-xs max-h-80 overflow-y-auto pr-1">
                {recentOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/5"
                  >
                    <span>
                      {o.pet_id ?? o.item_type} · ₹
                      {Math.round(o.amount_paise / 100)}
                    </span>
                    <span className="capitalize text-slate-300">{o.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Community Feedback Inbox */}
        <div className="rounded-3xl bg-[#11172a] border border-white/10 p-6">
          <h2 className="text-base font-bold text-white mb-3">
            Community Feedback Inbox ({feedbackList.length})
          </h2>
          {feedbackList.length === 0 ? (
            <p className="text-xs text-slate-400">No feedback messages yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs max-h-80 overflow-y-auto pr-1">
              {feedbackList.map((fb) => (
                <div
                  key={fb.id}
                  className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-white">
                      {fb.name}{" "}
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-300 text-[10px] ml-1 capitalize">
                        {fb.category.replace("_", " ")}
                      </span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {new Date(fb.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{fb.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
