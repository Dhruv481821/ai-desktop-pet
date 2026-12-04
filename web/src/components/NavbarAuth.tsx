"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { User } from "lucide-react";
import { pushAuthToDesktopPet } from "@/lib/desktopBridge";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface NavbarAuthProps {
  initialEmail?: string | null;
  initialAvatarUrl?: string | null;
}

export default function NavbarAuth({
  initialEmail = null,
  initialAvatarUrl = null,
}: NavbarAuthProps) {
  const [signedIn, setSignedIn] = useState<boolean>(Boolean(initialEmail));
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;

    let active = true;

    async function sync() {
      if (!supabase) return;
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      setSignedIn(Boolean(session?.user));
      const metaAvatar =
        typeof session?.user?.user_metadata?.avatar_url === "string"
          ? session.user.user_metadata.avatar_url
          : null;
      setAvatarUrl(metaAvatar);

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

    void sync();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setSignedIn(Boolean(session?.user));
      const metaAvatar =
        typeof session?.user?.user_metadata?.avatar_url === "string"
          ? session.user.user_metadata.avatar_url
          : null;
      setAvatarUrl(metaAvatar);
    });

    const onProfileUpdated = () => {
      void sync();
    };
    window.addEventListener("foxpet-profile-updated", onProfileUpdated);

    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener("foxpet-profile-updated", onProfileUpdated);
    };
  }, []);

  if (signedIn) {
    return (
      <Link
        href="/profile"
        prefetch={true}
        title="My Profile"
        aria-label="Profile"
        className="w-9 h-9 rounded-full bg-orange-500/20 hover:bg-orange-500/30 border border-orange-400/50 flex items-center justify-center text-orange-300 transition shrink-0 overflow-hidden"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt="Profile"
            className="w-full h-full object-cover"
          />
        ) : (
          <User className="w-4 h-4" />
        )}
      </Link>
    );
  }

  return (
    <Link
      href="/auth"
      className="px-4 py-2 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:brightness-110 text-slate-950 text-xs font-semibold shadow-lg shadow-orange-500/20 transition shrink-0"
    >
      Sign In
    </Link>
  );
}
