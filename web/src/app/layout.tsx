import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import BootPreloader from "@/components/BootPreloader";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import PwaManager from "@/components/PwaManager";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://foxdesk-ai.vercel.app"),
  title: {
    default: "FoxPet AI (foxpetai) — Your Desktop. Your AI Companion.",
    template: "%s | FoxPet AI",
  },
  description:
    "Floating 3D AI Desktop Pet for Windows 10/11. Quietly understands your focus every 5s, keeps screenshots 100% local & private, and unlocks 35+ collectible 3D companions.",
  keywords: [
    "AI desktop pet",
    "FoxPet AI",
    "Windows focus companion",
    "productivity pet",
    "Pomodoro desktop pet",
    "3D desktop mascot",
  ],
  authors: [{ name: "FoxPet AI" }],
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FoxPet AI",
  },
  icons: {
    icon: [
      { url: "/icon.png", type: "image/png", sizes: "256x256" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "256x256", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://foxdesk-ai.vercel.app",
    siteName: "FoxPet AI",
    title: "FoxPet AI — Your Desktop. Your AI Companion.",
    description:
      "Floating 3D AI Desktop Pet for Windows 10/11 with 100% local privacy, daily focus insights, and 35+ collectible companions.",
    images: [
      {
        url: "/assets/fox_happy.png",
        width: 256,
        height: 256,
        alt: "FoxPet AI Companion",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "FoxPet AI — Your Desktop. Your AI Companion.",
    description:
      "Floating 3D AI Desktop Pet for Windows 10/11 with 100% local privacy and collectible companions.",
    images: ["/assets/fox_happy.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased scroll-smooth`}
    >
      <body className="min-h-full bg-[#090d1a] text-slate-100 flex flex-col selection:bg-orange-500/30">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[10000] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-orange-500 focus:text-slate-950 focus:font-bold focus:text-xs"
        >
          Skip to main content
        </a>
        <BootPreloader />
        {children}
        <CookieConsentBanner />
        <PwaManager />
        <Analytics />
      </body>
    </html>
  );
}
