"use client";

import { useEffect, useState } from "react";
import { User } from "lucide-react";
import { pushAuthToDesktopPet } from "@/lib/desktopBridge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface NavbarAuthProps {
  initialEmail?: string | null;
}

export default function NavbarAuth({ initialEmail = null }: NavbarAuthProps) {
  const [email, setEmail] = useState<string | null>(initialEmail);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;

    async function sync() {
      if (!supabase) return;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (active) {
        setEmail(session?.user?.email ?? null);
        if (session?.access_token) {
          void pushAuthToDesktopPet({
            accessToken: session.access_token,
            email: session.user?.email ?? null,
            activePetId:
              typeof session.user?.user_metadata?.active_pet_id === "string"
                ? session.user.user_metadata.active_pet_id
                : null,
          });
        }
      }
    }

    void sync();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setEmail(session?.user?.email ?? null);
        if (session?.access_token) {
          void pushAuthToDesktopPet({
            accessToken: session.access_token,
            email: session.user?.email ?? null,
            activePetId:
              typeof session.user?.user_metadata?.active_pet_id === "string"
                ? session.user.user_metadata.active_pet_id
                : null,
          });
        }
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  if (email) {
    return (
      <a
        href="/profile"
        title={`Profile (${email})`}
        aria-label="Profile"
        className="w-9 h-9 rounded-full bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/40 flex items-center justify-center text-orange-300 transition shrink-0"
      >
        <User className="w-4 h-4" />
      </a>
    );
  }

  return (
    <a
      href="/auth"
      className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-semibold shadow-lg shadow-orange-500/20 transition shrink-0"
    >
      Sign In
    </a>
  );
}
