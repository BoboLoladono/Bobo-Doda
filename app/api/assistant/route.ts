import { NextRequest, NextResponse } from "next/server";
import type { Lang } from "@/lib/i18n";
import { text } from "@/lib/validate";
import {
  answerWithKnowledgeBase,
  buildAssistantSystemPrompt,
  resolveAssistantLang,
} from "@/lib/ai-assistant";

export const runtime = "nodejs";

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 20;
const rateLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (rateLog.get(ip) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  hits.push(now);
  rateLog.set(ip, hits);
  if (rateLog.size > 5000) rateLog.clear();
  return hits.length > RATE_MAX;
}

interface HistoryItem {
  role: "user" | "assistant";
  content: string;
}

function sanitizeHistory(raw: unknown): HistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const items: HistoryItem[] = [];
  for (const entry of raw.slice(-6)) {
    if (typeof entry !== "object" || entry === null) continue;
    const obj = entry as Record<string, unknown>;
    const role = obj.role === "assistant" ? "assistant" : obj.role === "user" ? "user" : null;
    const content = text(obj.content, 600);
    if (role && content) items.push({ role, content });
  }
  return items;
}

function sanitizeLang(raw: unknown): Lang {
  return raw === "ru" || raw === "en" ? raw : "uz";
}

function sanitizePath(raw: unknown): string | undefined {
  const s = text(raw, 120);
  return s.startsWith("/") ? s : undefined;
}

async function queryGemini(
  apiKey: string,
  systemPrompt: string,
  history: HistoryItem[],
  userMessage: string
): Promise<string | null> {
  const contents = [
    ...history.map((h) => ({
      role: h.role === "assistant" ? "model" : "user",
      parts: [{ text: h.content }],
    })),
    { role: "user", parts: [{ text: userMessage }] },
  ];

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 500,
        },
      }),
      signal: AbortSignal.timeout(8000),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const replyText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  return replyText || null;
}

async function queryOpenAI(
  apiKey: string,
  systemPrompt: string,
  history: HistoryItem[],
  userMessage: string
): Promise<string | null> {
  const messages = [
    { role: "system", content: systemPrompt },
    ...history.map((h) => ({ role: h.role, content: h.content })),
    { role: "user", content: userMessage },
  ];

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages,
      temperature: 0.35,
      max_tokens: 500,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const replyText = data.choices?.[0]?.message?.content?.trim();
  return replyText || null;
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-nf-client-connection-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown";

  if (isRateLimited(ip)) {
    return NextResponse.json({ ok: false, error: "RATE_LIMITED" }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_JSON" }, { status: 400 });
  }
  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ ok: false, error: "VALIDATION" }, { status: 400 });
  }

  const input = body as Record<string, unknown>;
  const message = text(input.message, 600);
  if (!message) {
    return NextResponse.json({ ok: false, error: "EMPTY_MESSAGE" }, { status: 400 });
  }

  const uiLang = sanitizeLang(input.lang);
  const effectiveLang = resolveAssistantLang(message, uiLang);
  const currentPath = sanitizePath(input.currentPath);
  const history = sanitizeHistory(input.history);

  const kb = answerWithKnowledgeBase(message, effectiveLang, currentPath);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  const openaiKey = process.env.OPENAI_API_KEY?.trim();

  if (geminiKey || openaiKey) {
    const systemPrompt = buildAssistantSystemPrompt(effectiveLang, currentPath, kb.reply);
    try {
      const llmReply = geminiKey
        ? await queryGemini(geminiKey, systemPrompt, history, message)
        : openaiKey
          ? await queryOpenAI(openaiKey, systemPrompt, history, message)
          : null;

      if (llmReply) {
        return NextResponse.json({
          ok: true,
          reply: llmReply,
          suggestions: kb.suggestions,
          links: kb.links,
          suggestSupport: kb.suggestSupport,
          mode: "ai" as const,
        });
      }
    } catch {
      /* Tashqi LLM vaqtincha javob bermasa — xatosiz KB javobiga o'tamiz. */
    }
  }

  return NextResponse.json({
    ok: true,
    ...kb,
  });
}
