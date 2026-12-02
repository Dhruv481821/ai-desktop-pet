export interface CartPetItem {
  id: string;
  name: string;
  rarity: string;
  price_inr: number;
  preview_image_url: string | null;
}

const STORAGE_KEY = "foxpet_cart_v1";
const CART_EVENT = "foxpet-cart-updated";

export function readCart(): CartPetItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartPetItem[]) : [];
  } catch {
    return [];
  }
}

export function writeCart(items: CartPetItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CART_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function addToCart(item: CartPetItem): CartPetItem[] {
  const current = readCart();
  if (current.some((x) => x.id === item.id)) {
    return current;
  }
  const next = [...current, item];
  writeCart(next);
  return next;
}

export function removeFromCart(petId: string): CartPetItem[] {
  const next = readCart().filter((x) => x.id !== petId);
  writeCart(next);
  return next;
}

export function clearCart(): void {
  writeCart([]);
}

export function subscribeCart(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => listener();
  window.addEventListener(CART_EVENT, handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener(CART_EVENT, handler);
    window.removeEventListener("storage", handler);
  };
}
