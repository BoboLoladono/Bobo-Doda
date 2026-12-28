import { NextRequest, NextResponse } from "next/server";
import type { Lang } from "@/lib/i18n";
import { text } from "@/lib/validate";
import { buildAssistantSystemPrompt } from "@/lib/ai-assistant";

export const runtime = "nodejs";

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 15;
const rateLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateLog.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  hits.push(now);
  rateLog.set(ip, hits);
  if (rateLog.size > 5000) rateLog.clear();
  return hits.length > RATE_MAX;
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-nf-client-connection-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";

  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "RATE_LIMITED" }, { status: 429 });
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { ok: false, error: "LIVE_NOT_CONFIGURED" },
      { status: 503 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await req.json();
    if (typeof parsed === "object" && parsed !== null) {
      body = parsed as Record<string, unknown>;
    }
  } catch {
    /* Ixtiyoriy parametrlar bo'sh bo'lsa default ishlaydi */
  }

  const lang: Lang = body.lang === "ru" || body.lang === "en" ? body.lang : "uz";
  const currentPathRaw = text(body.currentPath, 120);
  const currentPath = currentPathRaw.startsWith("/") ? currentPathRaw : undefined;

  const basePrompt = buildAssistantSystemPrompt(lang, currentPath);
  const voiceGuidance = [
    basePrompt,
    "Voice conversation mode instructions:",
    "- Speak naturally like a warm, friendly human specialist on Bobololadono.",
    "- If the user speaks Uzbek, respond in clear, natural literary/conversational Uzbek (Tashkent standard, NOT Tatar or Turkish accent). If Russian or English, respond fluently in that same language.",
    "- Keep voice replies concise (2-4 short natural sentences), avoid reading URLs, slashes, or markdown symbols aloud.",
    "- When the user starts a live session, greet them briefly and ask how you can help.",
  ].join("\n");

  try {
    const now = Date.now();
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1alpha/auth_tokens",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          uses: 1,
          expireTime: new Date(now + 15 * 60 * 1000).toISOString(),
          newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "TOKEN_MINT_FAILED" },
        { status: 502 }
      );
    }

    const data = (await res.json()) as { name?: string };
    if (!data.name) {
      return NextResponse.json(
        { ok: false, error: "TOKEN_EMPTY" },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      token: data.name,
      model: "models/gemini-3.1-flash-live-preview",
      voiceName: "Aoede",
      systemPrompt: voiceGuidance,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "LIVE_UNREACHABLE" },
      { status: 502 }
    );
  }
}
