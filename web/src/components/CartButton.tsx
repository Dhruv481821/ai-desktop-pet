"use client";

import { useEffect, useState } from "react";
import { ShoppingCart, Sparkles, Trash2, X } from "lucide-react";
import {
  clearCart,
  readCart,
  removeFromCart,
  subscribeCart,
  type CartPetItem,
} from "@/lib/cart";

export default function CartButton() {
  const [items, setItems] = useState<CartPetItem[]>([]);
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setItems(readCart());
    return subscribeCart(() => {
      setItems(readCart());
    });
  }, []);

  const totalInr = items.reduce((sum, item) => sum + (item.price_inr || 0), 0);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setNotice(null);
          setOpen(true);
        }}
        aria-label="My Cart"
        className="relative inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-medium transition cursor-pointer shrink-0"
      >
        <ShoppingCart className="w-4 h-4 text-orange-400" />
        <span className="hidden sm:inline">My Cart</span>
        {items.length > 0 && (
          <span className="ml-0.5 px-1.5 py-0.5 rounded-full bg-orange-500 text-slate-950 text-[10px] font-bold leading-none">
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md h-full bg-[#0e1428] border-l border-white/15 p-6 flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5 text-orange-400" />
                  <h2 className="text-lg font-bold text-white">
                    My Cart ({items.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {items.length === 0 ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  <p>Your cart is empty.</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Browse Normal, Rare, or Super Rare pets to add them here!
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-white/5 flex items-center justify-center shrink-0">
                          {item.preview_image_url ? (
                            <img
                              src={item.preview_image_url}
                              alt={item.name}
                              className="w-9 h-9 object-contain"
                            />
                          ) : (
                            <Sparkles className="w-5 h-5 text-orange-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-400 capitalize">
                            {item.rarity.replace("_", " ")} · ₹{item.price_inr}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer p-1"
                        title="Remove"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-white/10 pt-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">Subtotal</span>
                  <span className="text-xl font-bold text-white">
                    ₹{totalInr}
                  </span>
                </div>
                {totalInr >= 99 && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-xl px-3 py-2">
                    Tip: VIP All-Access Pass unlocks <strong>all pets</strong>{" "}
                    for just ₹99/mo!
                  </p>
                )}
                {notice && (
                  <p className="text-xs text-indigo-200 bg-indigo-500/15 border border-indigo-400/30 rounded-xl px-3 py-2">
                    {notice}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(
                        "Click Unlock on any pet in the Store (or get VIP Pass) once Razorpay keys are active!"
                      );
                    }}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950 font-bold text-xs hover:brightness-110 transition cursor-pointer"
                  >
                    Checkout (₹{totalInr})
                  </button>
                  <button
                    type="button"
                    onClick={() => clearCart()}
                    className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-slate-200 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
