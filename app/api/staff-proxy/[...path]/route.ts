import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const ALLOWED_ROOTS = new Set(["staff", "uploads"]);
const STAFF_REFRESH_COOKIE = "staff_refresh_token";
const BACKEND_COOKIE_PATH_RE = /Path=\/api\/v1\/staff\/auth/gi;
const PROXY_COOKIE_PATH = "Path=/api/staff-proxy/staff/auth";

function getBackendApiBase(): string | null {
  const raw = (process.env.NEXT_PUBLIC_API_URL ?? "").trim().replace(/\/+$/, "");
  return raw || null;
}

function sanitizeSegments(segments: string[]): string[] | null {
  if (segments.length === 0 || !ALLOWED_ROOTS.has(segments[0])) return null;
  for (const seg of segments) {
    if (!seg || seg === "." || seg === ".." || seg.includes("\\") || seg.includes("..")) {
      return null;
    }
  }
  return segments;
}

function extractStaffCookieHeader(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";").map((part) => part.trim());
  const match = parts.find((part) => part.startsWith(`${STAFF_REFRESH_COOKIE}=`));
  return match ?? null;
}

function rewriteSetCookie(cookie: string): string {
  return cookie.replace(BACKEND_COOKIE_PATH_RE, PROXY_COOKIE_PATH);
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const apiBase = getBackendApiBase();
  if (!apiBase) {
    return NextResponse.json(
      { code: "SERVER_MISCONFIGURED", message: "Backend API manzili sozlanmagan" },
      { status: 500 },
    );
  }

  const { path } = await context.params;
  const safeSegments = sanitizeSegments(path);
  if (!safeSegments) {
    return NextResponse.json({ code: "FORBIDDEN", message: "Ruxsat etilmagan yo'l" }, { status: 403 });
  }

  const targetUrl = new URL(`${apiBase}/${safeSegments.map(encodeURIComponent).join("/")}`);
  targetUrl.search = req.nextUrl.search;

  const headers = new Headers();
  for (const name of ["accept", "authorization", "content-type", "idempotency-key", "user-agent"]) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }
  // Forward client IP for backend rate-limiting/audit accuracy.
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);

  const staffCookie = extractStaffCookieHeader(req.headers.get("cookie"));
  if (staffCookie) headers.set("cookie", staffCookie);

  // Set Origin to an allowed STAFF_CORS_ORIGINS value if needed, though server-to-server does not require CORS.
  const method = req.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, {
      method,
      headers,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: "manual",
    });
  } catch {
    return NextResponse.json(
      { code: "BAD_GATEWAY", message: "Backend bilan bog'lanib bo'lmadi" },
      { status: 502 },
    );
  }

  const resHeaders = new Headers();
  for (const name of [
    "content-type",
    "content-disposition",
    "cache-control",
    "pragma",
    "expires",
    "x-request-id",
  ]) {
    const val = upstream.headers.get(name);
    if (val) resHeaders.set(name, val);
  }

  const setCookies =
    typeof upstream.headers.getSetCookie === "function"
      ? upstream.headers.getSetCookie()
      : [];
  for (const cookie of setCookies) {
    resHeaders.append("set-cookie", rewriteSetCookie(cookie));
  }

  if (upstream.status === 204 || upstream.status === 304) {
    return new NextResponse(null, { status: upstream.status, headers: resHeaders });
  }

  const responseBuffer = await upstream.arrayBuffer();
  return new NextResponse(responseBuffer, {
    status: upstream.status,
    headers: resHeaders,
  });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
