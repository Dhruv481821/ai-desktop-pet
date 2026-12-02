export type PetRarity = "free" | "normal" | "rare" | "super_rare";

export interface PetCatalogItem {
  id: string;
  name: string;
  tagline: string;
  rarity: PetRarity;
  price_inr: number;
  price_usd_cents: number;
  is_free: boolean;
  is_active?: boolean;
  accent_color: string;
  preview_image_url: string | null;
  sprite_pack_url?: string | null;
  sort_order: number;
}

export const RARITY_META: Record<
  PetRarity,
  { label: string; badgeClass: string; borderClass: string; description: string }
> = {
  free: {
    label: "Free Starter",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
    borderClass: "border-emerald-400/25",
    description: "Included free with AIDesktopPet.exe",
  },
  normal: {
    label: "Normal",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/30",
    borderClass: "border-sky-400/25",
    description: "Everyday desk companions (from ₹69)",
  },
  rare: {
    label: "Rare",
    badgeClass: "bg-violet-500/15 text-violet-300 border-violet-400/30",
    borderClass: "border-violet-400/30",
    description: "Distinct personalities & themed poses (₹300+)",
  },
  super_rare: {
    label: "Super Rare",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-400/40",
    borderClass: "border-amber-400/40",
    description: "Mythic collector pets with special aura (₹400+)",
  },
};

export const FREE_STARTER_IDS = ["fox", "cat", "bot"] as const;

export const FALLBACK_PET_CATALOG: PetCatalogItem[] = [
  {
    id: "fox",
    name: "Bandana Fox",
    tagline: "Curious, warm, and always cheering your focus streaks.",
    rarity: "free",
    price_inr: 0,
    price_usd_cents: 0,
    is_free: true,
    accent_color: "#f97316",
    preview_image_url: "/assets/fox.png",
    sort_order: 1,
  },
  {
    id: "cat",
    name: "Tabby Kitten",
    tagline: "Cozy study buddy who naps when you rest.",
    rarity: "free",
    price_inr: 0,
    price_usd_cents: 0,
    is_free: true,
    accent_color: "#f59e0b",
    preview_image_url: "/assets/pets/cat.png",
    sort_order: 2,
  },
  {
    id: "bot",
    name: "Owl Bot",
    tagline: "Minimalist AI sentinel built for deep coding sessions.",
    rarity: "free",
    price_inr: 0,
    price_usd_cents: 0,
    is_free: true,
    accent_color: "#38bdf8",
    preview_image_url: "/assets/pets/bot.png",
    sort_order: 3,
  },
  {
    id: "panda",
    name: "Bamboo Panda",
    tagline: "Calm Pomodoro companion for long study marathons.",
    rarity: "normal",
    price_inr: 69,
    price_usd_cents: 149,
    is_free: false,
    accent_color: "#22c55e",
    preview_image_url: "/assets/pets/panda.png",
    sort_order: 10,
  },
  {
    id: "penguin",
    name: "Chill Penguin",
    tagline: "Cool-headed focus partner for late-night builds.",
    rarity: "normal",
    price_inr: 79,
    price_usd_cents: 179,
    is_free: false,
    accent_color: "#06b6d4",
    preview_image_url: "/assets/pets/penguin.png",
    sort_order: 11,
  },
  {
    id: "shiba",
    name: "Shiba Inu",
    tagline: "Loyal streak keeper that nudges you off distractions.",
    rarity: "normal",
    price_inr: 89,
    price_usd_cents: 199,
    is_free: false,
    accent_color: "#eab308",
    preview_image_url: "/assets/pets/shiba.png",
    sort_order: 12,
  },
  {
    id: "bunny",
    name: "Cloud Bunny",
    tagline: "Soft aesthetic companion for writing & design.",
    rarity: "normal",
    price_inr: 99,
    price_usd_cents: 229,
    is_free: false,
    accent_color: "#ec4899",
    preview_image_url: "/assets/pets/bunny.png",
    sort_order: 13,
  },
  {
    id: "baby-dragon",
    name: "Baby Dragon",
    tagline: "Sparks up when you hit consecutive focus goals.",
    rarity: "rare",
    price_inr: 349,
    price_usd_cents: 599,
    is_free: false,
    accent_color: "#ef4444",
    preview_image_url: "/assets/pets/baby-dragon.png",
    sort_order: 20,
  },
  {
    id: "cyber-wolf",
    name: "Cyber Wolf",
    tagline: "Neon-visor sentinel for hardcore sprint nights.",
    rarity: "rare",
    price_inr: 379,
    price_usd_cents: 649,
    is_free: false,
    accent_color: "#8b5cf6",
    preview_image_url: "/assets/pets/cyber-wolf.png",
    sort_order: 21,
  },
  {
    id: "red-panda",
    name: "Red Panda",
    tagline: "Playful desk acrobat with expressive break reminders.",
    rarity: "rare",
    price_inr: 399,
    price_usd_cents: 699,
    is_free: false,
    accent_color: "#f97316",
    preview_image_url: "/assets/pets/red-panda.png",
    sort_order: 22,
  },
  {
    id: "golden-kitsune",
    name: "Golden Kitsune",
    tagline: "Nine-tailed mythic guardian with golden aura effects.",
    rarity: "super_rare",
    price_inr: 499,
    price_usd_cents: 899,
    is_free: false,
    accent_color: "#facc15",
    preview_image_url: "/assets/pets/golden-kitsune.png",
    sort_order: 30,
  },
  {
    id: "galaxy-phoenix",
    name: "Galaxy Phoenix",
    tagline: "Cosmic companion unlocked with exclusive stardust glow.",
    rarity: "super_rare",
    price_inr: 599,
    price_usd_cents: 999,
    is_free: false,
    accent_color: "#a855f7",
    preview_image_url: "/assets/pets/galaxy-phoenix.png",
    sort_order: 31,
  },
];
