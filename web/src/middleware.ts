import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";

const SCANNER_UA_RE =
  /(sqlmap|nikto|nmap|masscan|acunetix|nessus|openvas|wpscan|dirbuster|gobuster|ffuf|nuclei|zgrab|python-requests\/|go-http-client|curl\/)/i;

const ALLOWED_ORIGINS = new Set([
  "https://foxdesk-ai.vercel.app",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
]);

function isAllowedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Same-origin navigations or native clients without Origin
  if (ALLOWED_ORIGINS.has(origin)) return true;
  const host = request.headers.get("host");
  if (host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ip = getClientIp(request);
  const ua = request.headers.get("user-agent") ?? "";

  // Allow Razorpay webhooks and health checks without browser UA/Origin checks
  if (pathname === "/api/payments/webhook" || pathname === "/api/health") {
    return NextResponse.next();
  }

  // Block known vulnerability scanners / scripted bot tools on API & auth routes
  if (
    (pathname.startsWith("/api/") || pathname.startsWith("/auth")) &&
    (!ua || SCANNER_UA_RE.test(ua))
  ) {
    return NextResponse.json(
      { error: "Automated requests are not permitted." },
      { status: 403 }
    );
  }

  // CSRF / Cross-origin check on state-changing API calls
  if (
    pathname.startsWith("/api/") &&
    request.method !== "GET" &&
    request.method !== "HEAD" &&
    request.method !== "OPTIONS" &&
    !isAllowedOrigin(request)
  ) {
    return NextResponse.json(
      { error: "Cross-origin request blocked." },
      { status: 403 }
    );
  }

  // Tiered rate limiting
  let bucketKey = `api:${ip}`;
  let limit = 120;
  const windowMs = 60_000;

  if (pathname.startsWith("/api/payments/")) {
    bucketKey = `pay:${ip}`;
    limit = 20;
  } else if (pathname === "/api/feedback") {
    bucketKey = `fb:${ip}`;
    limit = 5;
  } else if (pathname.startsWith("/auth")) {
    bucketKey = `auth:${ip}`;
    limit = 30;
  } else if (
    pathname.startsWith("/api/economy") ||
    pathname.startsWith("/api/promo/") ||
    pathname.startsWith("/api/social/")
  ) {
    bucketKey = `app:${ip}`;
    limit = 60;
  }

  const rl = checkRateLimit(bucketKey, limit, windowMs);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: "Too many requests. Please slow down and try again shortly.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rl.retryAfterSeconds),
          "X-RateLimit-Remaining": "0",
        },
      }
    );
  }

  const response = NextResponse.next();
  if (pathname.startsWith("/api/") || pathname.startsWith("/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: ["/api/:path*", "/auth/:path*", "/auth", "/admin/:path*", "/admin"],
};
