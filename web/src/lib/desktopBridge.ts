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
