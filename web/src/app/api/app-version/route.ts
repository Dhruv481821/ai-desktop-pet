import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export const LATEST_APK_VERSION = "1.1";
export const LATEST_APK_VERSION_CODE = 2;

export async function GET() {
  return NextResponse.json(
    {
      version: LATEST_APK_VERSION,
      versionCode: LATEST_APK_VERSION_CODE,
      downloadUrl: "/download/FoxPetAI.apk",
      notes: "Instant pre-loading screen, faster startup & security updates.",
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
