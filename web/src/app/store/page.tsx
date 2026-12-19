import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import MobileAppNav from "@/components/MobileAppNav";
import NavbarAuth from "@/components/NavbarAuth";
import NavbarMessages from "@/components/NavbarMessages";
import NavbarNotifications from "@/components/NavbarNotifications";
import PetStoreClient from "@/components/PetStoreClient";
import { FALLBACK_PET_CATALOG } from "@/lib/pets";

export default function MobileStorePage() {
  return (
    <div className="min-h-screen bg-[#090d1a] text-slate-100 pb-24">
      <header className="sticky top-0 z-40 backdrop-blur-xl bg-[#090d1a]/90 border-b border-white/10 px-4 h-14 flex items-center justify-between gap-3">
        <Link
          href="/app"
          prefetch={true}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white"
        >
          <ArrowLeft className="w-4 h-4 text-orange-400" aria-hidden="true" />
          App Home
        </Link>
        <span className="text-sm font-extrabold text-white">
          FoxPet <span className="text-orange-400">Store</span>
        </span>
        <div className="flex items-center gap-2">
          <NavbarNotifications initialSignedIn={false} />
          <NavbarMessages initialSignedIn={false} />
          <NavbarAuth initialEmail={null} initialAvatarUrl={null} />
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-4">
        <PetStoreClient
          initialPets={FALLBACK_PET_CATALOG}
          autoSyncOnMount={true}
        />
      </main>

      <MobileAppNav />
    </div>
  );
}
