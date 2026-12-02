"use client";

import { useCallback, useEffect, useState } from "react";
import { Play, Power } from "lucide-react";
import {
  controlDesktopPet,
  getDesktopPetStatus,
  launchDesktopPet,
} from "@/lib/desktopBridge";

export default function PetPowerControl() {
  const [running, setRunning] = useState(false);
  const [character, setCharacter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const checkStatus = useCallback(async () => {
    const st = await getDesktopPetStatus();
    setRunning(Boolean(st.running));
    setCharacter(st.character ?? null);
  }, []);

  useEffect(() => {
    void checkStatus();
    const id = setInterval(() => {
      void checkStatus();
    }, 4000);
    return () => clearInterval(id);
  }, [checkStatus]);

  async function handleTurnOn() {
    setBusy(true);
    launchDesktopPet();
    setTimeout(() => {
      void checkStatus();
      setBusy(false);
    }, 2200);
  }

  async function handleTurnOff() {
    setBusy(true);
    await controlDesktopPet("quit");
    setTimeout(() => {
      void checkStatus();
      setBusy(false);
    }, 800);
  }

  if (running) {
    return (
      <button
        type="button"
        onClick={handleTurnOff}
        disabled={busy}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
      >
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <Power className="w-3.5 h-3.5" />
        {busy
          ? "Turning Off..."
          : `Turn Off Pet${character ? ` (${character})` : ""}`}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleTurnOn}
      disabled={busy}
      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-xs font-semibold transition cursor-pointer disabled:opacity-60"
    >
      <Play className="w-3.5 h-3.5 fill-current" />
      {busy ? "Launching..." : "Launch Desktop Pet"}
    </button>
  );
}
