import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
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
  title: "FoxPet AI (foxpetai) — Your Desktop. Your AI Companion.",
  description:
    "Floating 3D AI Desktop Pet for Windows 10/11. Understands your work every 5s with Gemini Vision, keeps screenshots strictly local, and unlocks collectible pets.",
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
        {children}
      </body>
    </html>
  );
}
