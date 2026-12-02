export interface DesktopPetStatus {
  running: boolean;
  character?: string;
  paused?: boolean;
  size?: "small" | "medium" | "large";
}

export async function pushAuthToDesktopPet(payload: {
  accessToken: string;
  email?: string | null;
  activePetId?: string | null;
}): Promise<boolean> {
  if (typeof window === "undefined" || !payload.accessToken) {
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1200);
  try {
    const res = await fetch("http://127.0.0.1:8767/api/cloud-auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function getDesktopPetStatus(): Promise<DesktopPetStatus> {
  if (typeof window === "undefined") {
    return { running: false };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch("http://127.0.0.1:8767/api/status", {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) return { running: false };
    return (await res.json()) as DesktopPetStatus;
  } catch {
    return { running: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function controlDesktopPet(
  action: "quit" | "pause" | "resume" | "show" | "set_size",
  extra?: Record<string, unknown>
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch("http://127.0.0.1:8767/api/cloud-control", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...(extra ?? {}) }),
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function launchDesktopPet(): void {
  if (typeof window === "undefined") return;
  window.location.href = "foxpet://open";
}
