import { NextRequest, NextResponse } from "next/server";
import type { Lang } from "@/lib/i18n";
import { text } from "@/lib/validate";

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

function cleanSpeechInput(raw: string): string {
  return raw
    .replace(/\(\/[^)]+\)/g, "")
    .replace(/[•*#`]/g, " ")
    .replace(/\n+/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

/** 24kHz mono 16-bit PCM buferiga standart 44-baytlik WAV header qo'shadi. */
function pcm24kToWav(pcmBuffer: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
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
      { ok: false, error: "TTS_NOT_CONFIGURED" },
      { status: 503 }
    );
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
  const cleaned = cleanSpeechInput(text(input.text, 750));
  if (!cleaned) {
    return NextResponse.json({ ok: false, error: "EMPTY_TEXT" }, { status: 400 });
  }

  const lang: Lang = input.lang === "ru" || input.lang === "en" ? input.lang : "uz";
  const langPrompt =
    lang === "ru"
      ? `Read aloud naturally in warm fluent Russian: ${cleaned}`
      : lang === "en"
        ? `Read aloud naturally in warm fluent English: ${cleaned}`
        : `Read aloud naturally in warm clear standard Uzbek (Latin Uzbek, not Tatar or Turkish): ${cleaned}`;

  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-tts-preview:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: langPrompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Aoede" },
              },
            },
          },
        }),
        signal: AbortSignal.timeout(18000),
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "TTS_UPSTREAM_FAILED" },
        { status: 502 }
      );
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ inlineData?: { data?: string } }> };
      }>;
    };
    const b64 = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!b64) {
      return NextResponse.json(
        { ok: false, error: "TTS_EMPTY" },
        { status: 502 }
      );
    }

    const wav = pcm24kToWav(Buffer.from(b64, "base64"));
    return new NextResponse(new Uint8Array(wav), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Content-Length": String(wav.length),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "TTS_TIMEOUT" },
      { status: 504 }
    );
  }
}
