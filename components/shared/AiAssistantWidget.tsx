"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { isAdminSurfaceHost } from "@/lib/admin-routes";
import type { AssistantLink, AssistantReply } from "@/lib/ai-assistant";
import {
  PcmLivePlayer,
  downsampleFloat32ToInt16Base64,
} from "@/lib/gemini-live-client";
import { useT, type Lang } from "@/lib/i18n";
import { RobotMascot, type MascotState } from "./RobotMascot";
import { useSupportModal } from "./SupportModalProvider";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: AssistantLink[];
  suggestSupport?: boolean;
}

type LiveStatus = "off" | "connecting" | "active";

interface LiveServerMessage {
  setupComplete?: unknown;
  serverContent?: {
    interrupted?: boolean;
    turnComplete?: boolean;
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: {
      parts?: Array<{ inlineData?: { data?: string; mimeType?: string } }>;
    };
  };
}

const COPY: Record<
  Lang,
  {
    fabLabel: string;
    fabBadge: string;
    title: string;
    subtitleIdle: string;
    subtitleLiveConnecting: string;
    subtitleLiveListening: string;
    subtitleThinking: string;
    subtitleSpeaking: string;
    welcome: string;
    placeholder: string;
    placeholderLive: string;
    send: string;
    thinking: string;
    voiceOn: string;
    voiceOff: string;
    voiceToggleTitle: string;
    liveStart: string;
    liveStop: string;
    liveBtnLabel: string;
    liveBanner: string;
    listenMsg: string;
    loadingAudioMsg: string;
    stopMsg: string;
    micDenied: string;
    liveError: string;
    ttsError: string;
    supportBtn: string;
    resetBtn: string;
    closeBtn: string;
    errorFallback: string;
    starters: string[];
  }
> = {
  uz: {
    fabLabel: "Bobo AI robot yordamchini ochish",
    fabBadge: "Bobo AI",
    title: "Bobo AI",
    subtitleIdle: "Yozing yoki jonli gaplashing • 24/7",
    subtitleLiveConnecting: "Jonli ovoz ulanmoqda...",
    subtitleLiveListening: "Jonli suhbat • Gapiravering...",
    subtitleThinking: "Javob tayyorlanmoqda...",
    subtitleSpeaking: "Ovozli javob bermoqda...",
    welcome:
      "Assalomu alaykum! Men Bobo AI yordamchiman. Istasangiz yozib so'rang, istasangiz «Jonli suhbat» tugmasini bosib odamga o'xshash tabiiy ovozda bemalol gaplashing.",
    placeholder: "Savolingizni yozing...",
    placeholderLive: "Jonli suhbat faol — gapiring yoki yozing...",
    send: "Yuborish",
    thinking: "O'ylayapman...",
    voiceOn: "Ovozli",
    voiceOff: "Ovoz o'chiq",
    voiceToggleTitle: "Yozma javoblarni ham tabiiy ovozda o'qib berish",
    liveStart: "Jonli ovozli suhbatni boshlash",
    liveStop: "Jonli suhbatni tugatish",
    liveBtnLabel: "Jonli suhbat",
    liveBanner: "Jonli ovozli rejim faol — bemalol gaplashing, istalgan payt to'xtatib bo'lasiz.",
    listenMsg: "Tinglash",
    loadingAudioMsg: "Ovoz...",
    stopMsg: "To'xtatish",
    micDenied:
      "Mikrofonga ruxsat berilmadi. Brauzer manzil satridan mikrofonga ruxsat bering yoki yozma rejimdan foydalaning.",
    liveError:
      "Jonli ovozli ulanishda xatolik yuz berdi. Qayta urinib ko'ring yoki yozib so'rang.",
    ttsError: "Ovozli ijro vaqtincha band, matn orqali o'qishingiz mumkin.",
    supportBtn: "Operatorga yozish",
    resetBtn: "Yangilash",
    closeBtn: "Yopish",
    errorFallback:
      "Aloqada qisqa uzilish bo'ldi. Qayta urinib ko'ring yoki jonli operatorimizga yozing.",
    starters: [
      "Platforma qanday ishlaydi?",
      "Ro'yxatdan qanday o'tiladi?",
      "To'lov va Escrow kafolati bormi?",
      "Mutaxassis bo'lib qanday boshlayman?",
    ],
  },
  ru: {
    fabLabel: "Открыть робота-помощника Bobo AI",
    fabBadge: "Bobo AI",
    title: "Bobo AI",
    subtitleIdle: "Пишите или общайтесь голосом • 24/7",
    subtitleLiveConnecting: "Подключаю живой голос...",
    subtitleLiveListening: "Живой диалог • Говорите...",
    subtitleThinking: "Готовлю ответ...",
    subtitleSpeaking: "Говорит Bobo AI...",
    welcome:
      "Здравствуйте! Я робот-помощник Bobo AI. Можете писать в чат или нажать «Живой голос» и свободно общаться живым голосом в реальном времени.",
    placeholder: "Напишите вопрос...",
    placeholderLive: "Живой диалог активен — говорите или пишите...",
    send: "Отправить",
    thinking: "Думаю...",
    voiceOn: "Голос вкл",
    voiceOff: "Без звука",
    voiceToggleTitle: "Озвучивать текстовые ответы живым голосом",
    liveStart: "Начать живой голосовой диалог",
    liveStop: "Завершить голосовой диалог",
    liveBtnLabel: "Живой голос",
    liveBanner: "Живой голосовой режим активен — говорите естественно, можно перебивать.",
    listenMsg: "Озвучить",
    loadingAudioMsg: "Аудио...",
    stopMsg: "Стоп",
    micDenied:
      "Доступ к микрофону запрещён. Разрешите микрофон в браузере или пишите текстом.",
    liveError:
      "Не удалось подключить живой голос. Попробуйте ещё раз или напишите текстом.",
    ttsError: "Озвучка временно недоступна, ответ доступен в тексте.",
    supportBtn: "Написать оператору",
    resetBtn: "Сбросить",
    closeBtn: "Закрыть",
    errorFallback:
      "Произошёл временный сбой сети. Попробуйте ещё раз или напишите оператору.",
    starters: [
      "Как работает платформа?",
      "Как зарегистрироваться?",
      "Как работает оплата и эскроу?",
      "Как стать специалистом?",
    ],
  },
  en: {
    fabLabel: "Open Bobo AI robot assistant",
    fabBadge: "Bobo AI",
    title: "Bobo AI",
    subtitleIdle: "Type or talk live • 24/7",
    subtitleLiveConnecting: "Connecting live voice...",
    subtitleLiveListening: "Live voice active • Speak now...",
    subtitleThinking: "Preparing answer...",
    subtitleSpeaking: "Speaking...",
    welcome:
      "Hello! I'm Bobo AI. You can chat via text or tap «Live Voice» to have a natural, real-time voice conversation.",
    placeholder: "Type your question...",
    placeholderLive: "Live voice active — speak or type...",
    send: "Send",
    thinking: "Thinking...",
    voiceOn: "Voice on",
    voiceOff: "Muted",
    voiceToggleTitle: "Read text replies aloud with natural Gemini voice",
    liveStart: "Start live voice conversation",
    liveStop: "End live voice call",
    liveBtnLabel: "Live Voice",
    liveBanner: "Live voice session active — speak naturally anytime.",
    listenMsg: "Listen",
    loadingAudioMsg: "Audio...",
    stopMsg: "Stop",
    micDenied:
      "Microphone permission was denied. Allow mic access in browser settings or type below.",
    liveError: "Live voice connection failed. Please try again or use text chat.",
    ttsError: "Audio playback temporarily unavailable.",
    supportBtn: "Message support",
    resetBtn: "Reset",
    closeBtn: "Close",
    errorFallback:
      "Temporary connection issue. Please try again or reach out to human support.",
    starters: [
      "How does Bobololadono work?",
      "How do I register?",
      "How do payments & escrow work?",
      "How do I start as a specialist?",
    ],
  },
};

const emptySubscribe = () => () => {};

function createWelcomeMessage(lang: Lang): ChatMessage {
  return {
    id: "welcome",
    role: "assistant",
    content: COPY[lang].welcome,
  };
}

export function AiAssistantWidget() {
  const pathname = usePathname() ?? "";
  const { lang } = useT();
  const { openSupportModal } = useSupportModal();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("off");
  const [liveSpeaking, setLiveSpeaking] = useState(false);
  const [ttsLoadingId, setTtsLoadingId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceAutoPlay, setVoiceAutoPlay] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(lang),
  ]);
  const [suggestions, setSuggestions] = useState<string[]>(() => COPY[lang].starters);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const msgSeqRef = useRef(0);

  // TTS audio playback refs (for text mode)
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const ttsAbortRef = useRef<AbortController | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  // Gemini Live session refs
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);
  const liveCaptureCtxRef = useRef<AudioContext | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const livePlayerRef = useRef<PcmLivePlayer | null>(null);
  const liveUserMsgIdRef = useRef<string | null>(null);
  const liveAssistantMsgIdRef = useRef<string | null>(null);

  const isAdmin =
    !mounted ||
    !pathname ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/rahbariyat") ||
    pathname.startsWith("/google-callback") ||
    isAdminSurfaceHost();

  const stopTtsAudio = useCallback(() => {
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
      audioElRef.current = null;
    }
    setTtsLoadingId(null);
    setSpeakingId(null);
  }, []);

  const stopLiveSession = useCallback(() => {
    if (liveProcessorRef.current) {
      try {
        liveProcessorRef.current.disconnect();
        liveProcessorRef.current.onaudioprocess = null;
      } catch {
        /* ignore */
      }
      liveProcessorRef.current = null;
    }
    if (liveCaptureCtxRef.current) {
      if (liveCaptureCtxRef.current.state !== "closed") {
        void liveCaptureCtxRef.current.close().catch(() => {});
      }
      liveCaptureCtxRef.current = null;
    }
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((track) => track.stop());
      liveStreamRef.current = null;
    }
    if (liveWsRef.current) {
      try {
        liveWsRef.current.close(1000);
      } catch {
        /* ignore */
      }
      liveWsRef.current = null;
    }
    if (livePlayerRef.current) {
      livePlayerRef.current.close();
      livePlayerRef.current = null;
    }
    liveUserMsgIdRef.current = null;
    liveAssistantMsgIdRef.current = null;
    setLiveSpeaking(false);
    setLiveStatus("off");
  }, []);

  const playGeminiSpeech = useCallback(
    async (msgId: string, rawText: string) => {
      stopTtsAudio();
      setNotice(null);

      try {
        let blobUrl = ttsCacheRef.current.get(msgId);
        if (!blobUrl) {
          setTtsLoadingId(msgId);
          const controller = new AbortController();
          ttsAbortRef.current = controller;

          const res = await fetch("/api/assistant/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text: rawText, lang }),
            signal: controller.signal,
          });
          if (!res.ok) {
            throw new Error("TTS_ERROR");
          }
          const wavBlob = await res.blob();
          blobUrl = URL.createObjectURL(wavBlob);
          ttsCacheRef.current.set(msgId, blobUrl);
          ttsAbortRef.current = null;
          setTtsLoadingId(null);
        }

        const audio = new Audio(blobUrl);
        audioElRef.current = audio;
        setSpeakingId(msgId);

        audio.onended = () => {
          setSpeakingId((prev) => (prev === msgId ? null : prev));
          if (audioElRef.current === audio) audioElRef.current = null;
        };
        audio.onerror = () => {
          setSpeakingId((prev) => (prev === msgId ? null : prev));
          if (audioElRef.current === audio) audioElRef.current = null;
          setNotice(COPY[lang].ttsError);
        };

        await audio.play();
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setTtsLoadingId(null);
        setSpeakingId(null);
        setNotice(COPY[lang].ttsError);
      }
    },
    [lang, stopTtsAudio]
  );

  const appendLiveTranscript = useCallback(
    (role: "user" | "assistant", chunk: string) => {
      if (!chunk) return;
      const targetRef =
        role === "user" ? liveUserMsgIdRef : liveAssistantMsgIdRef;

      if (!targetRef.current) {
        const newId = `${role === "user" ? "lu" : "la"}-${++msgSeqRef.current}`;
        targetRef.current = newId;
        setMessages((prev) => [...prev, { id: newId, role, content: chunk }]);
        return;
      }

      const activeId = targetRef.current;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === activeId ? { ...m, content: `${m.content}${chunk}` } : m
        )
      );
    },
    []
  );

  const startLiveSession = useCallback(async () => {
    if (liveStatus !== "off") {
      stopLiveSession();
      return;
    }

    stopTtsAudio();
    setNotice(null);
    setLiveStatus("connecting");

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("NO_MIC_API");
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      liveStreamRef.current = stream;

      const player = new PcmLivePlayer((speaking) => setLiveSpeaking(speaking));
      livePlayerRef.current = player;

      const tokenRes = await fetch("/api/assistant/live-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lang, currentPath: pathname }),
      });

      const tokenJson = (await tokenRes.json().catch(() => null)) as
        | {
            ok: true;
            token: string;
            model: string;
            voiceName: string;
            systemPrompt: string;
          }
        | { ok: false; error?: string }
        | null;

      if (!tokenRes.ok || !tokenJson || !tokenJson.ok) {
        throw new Error("LIVE_TOKEN_ERROR");
      }

      const wsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(
        tokenJson.token
      )}`;
      const ws = new WebSocket(wsUrl);
      liveWsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            setup: {
              model: tokenJson.model,
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: tokenJson.voiceName },
                  },
                },
              },
              outputAudioTranscription: {},
              inputAudioTranscription: {},
              systemInstruction: {
                parts: [{ text: tokenJson.systemPrompt }],
              },
            },
          })
        );
      };

      ws.onmessage = async (event) => {
        const raw =
          typeof event.data === "string"
            ? event.data
            : event.data instanceof Blob
              ? await event.data.text()
              : "";
        if (!raw) return;

        let msg: LiveServerMessage;
        try {
          msg = JSON.parse(raw) as LiveServerMessage;
        } catch {
          return;
        }

        if (msg.setupComplete) {
          setLiveStatus("active");

          // Start streaming 16kHz PCM mic audio once Gemini Live is ready
          const captureCtx = new AudioContext();
          liveCaptureCtxRef.current = captureCtx;
          if (captureCtx.state === "suspended") {
            void captureCtx.resume();
          }
          const source = captureCtx.createMediaStreamSource(stream);
          const processor = captureCtx.createScriptProcessor(4096, 1, 1);
          liveProcessorRef.current = processor;

          // Zero-gain sink prevents microphone feedback echo in speakers
          const silentGain = captureCtx.createGain();
          silentGain.gain.value = 0;

          processor.onaudioprocess = (audioEv) => {
            if (ws.readyState !== WebSocket.OPEN) return;
            const channel = audioEv.inputBuffer.getChannelData(0);
            const b64 = downsampleFloat32ToInt16Base64(
              channel,
              captureCtx.sampleRate,
              16000
            );
            ws.send(
              JSON.stringify({
                realtimeInput: {
                  audio: { mimeType: "audio/pcm;rate=16000", data: b64 },
                },
              })
            );
          };

          source.connect(processor);
          processor.connect(silentGain);
          silentGain.connect(captureCtx.destination);
          return;
        }

        const sc = msg.serverContent;
        if (!sc) return;

        if (sc.interrupted) {
          livePlayerRef.current?.interrupt();
          liveAssistantMsgIdRef.current = null;
        }

        if (sc.inputTranscription?.text) {
          liveAssistantMsgIdRef.current = null;
          appendLiveTranscript("user", sc.inputTranscription.text);
        }

        if (sc.outputTranscription?.text) {
          liveUserMsgIdRef.current = null;
          appendLiveTranscript("assistant", sc.outputTranscription.text);
        }

        if (sc.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            const b64 = part.inlineData?.data;
            if (b64) {
              livePlayerRef.current?.enqueueBase64Pcm(b64);
            }
          }
        }

        if (sc.turnComplete) {
          liveUserMsgIdRef.current = null;
          liveAssistantMsgIdRef.current = null;
        }
      };

      ws.onerror = () => {
        setNotice(COPY[lang].liveError);
        stopLiveSession();
      };

      ws.onclose = (ev) => {
        if (ev.code !== 1000 && liveWsRef.current === ws) {
          setNotice(COPY[lang].liveError);
        }
        if (liveWsRef.current === ws) {
          stopLiveSession();
        }
      };
    } catch (err) {
      stopLiveSession();
      if (
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")
      ) {
        setNotice(COPY[lang].micDenied);
      } else {
        setNotice(COPY[lang].liveError);
      }
    }
  }, [
    appendLiveTranscript,
    lang,
    liveStatus,
    pathname,
    stopLiveSession,
    stopTtsAudio,
  ]);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        return [createWelcomeMessage(lang)];
      }
      return prev;
    });
    setSuggestions(COPY[lang].starters);
    setNotice(null);
  }, [lang]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open, loading, liveStatus]);

  useEffect(() => {
    if (!open) {
      stopLiveSession();
      stopTtsAudio();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open, stopLiveSession, stopTtsAudio]);

  useEffect(() => {
    const cache = ttsCacheRef.current;
    return () => {
      stopLiveSession();
      stopTtsAudio();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, [stopLiveSession, stopTtsAudio]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || loading) return;

      setNotice(null);

      // If Gemini Live call is open, route typed text straight into the active Live session
      if (
        liveStatus === "active" &&
        liveWsRef.current &&
        liveWsRef.current.readyState === WebSocket.OPEN
      ) {
        liveUserMsgIdRef.current = null;
        liveAssistantMsgIdRef.current = null;
        setMessages((prev) => [
          ...prev,
          { id: `u-${++msgSeqRef.current}`, role: "user", content: trimmed },
        ]);
        setInput("");
        liveWsRef.current.send(
          JSON.stringify({ realtimeInput: { text: trimmed } })
        );
        return;
      }

      stopTtsAudio();

      const userMsg: ChatMessage = {
        id: `u-${++msgSeqRef.current}`,
        role: "user",
        content: trimmed,
      };
      const historyPayload = messages
        .filter((m) => m.id !== "welcome")
        .slice(-6)
        .map((m) => ({ role: m.role, content: m.content }));

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setLoading(true);

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: trimmed,
            lang,
            currentPath: pathname,
            history: historyPayload,
          }),
        });

        const data = (await res.json().catch(() => null)) as
          | ({ ok: true } & AssistantReply)
          | { ok: false; error?: string }
          | null;

        if (!res.ok || !data || !data.ok) {
          throw new Error(data && !data.ok ? data.error ?? "ERROR" : "HTTP_ERROR");
        }

        const msgId = `a-${++msgSeqRef.current}`;
        const assistantMsg: ChatMessage = {
          id: msgId,
          role: "assistant",
          content: data.reply,
          links: data.links,
          suggestSupport: data.suggestSupport,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions.slice(0, 4));
        }

        if (voiceAutoPlay) {
          void playGeminiSpeech(msgId, data.reply);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${++msgSeqRef.current}`,
            role: "assistant",
            content: COPY[lang].errorFallback,
            suggestSupport: true,
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [
      lang,
      liveStatus,
      loading,
      messages,
      pathname,
      playGeminiSpeech,
      stopTtsAudio,
      voiceAutoPlay,
    ]
  );

  if (isAdmin) return null;

  const copy = COPY[lang];
  const isBottomActionPage =
    /\/(my-jobs\/yangi|services\/yangi|settings\/royxat|taklif|billing|contracts\/)/.test(
      pathname
    );

  const mascotState: MascotState =
    liveStatus === "connecting" || loading || Boolean(ttsLoadingId)
      ? "thinking"
      : liveSpeaking || Boolean(speakingId)
        ? "speaking"
        : liveStatus === "active"
          ? "listening"
          : "idle";

  const subtitleText =
    liveStatus === "connecting"
      ? copy.subtitleLiveConnecting
      : liveSpeaking || Boolean(speakingId)
        ? copy.subtitleSpeaking
        : liveStatus === "active"
          ? copy.subtitleLiveListening
          : loading || Boolean(ttsLoadingId)
            ? copy.subtitleThinking
            : copy.subtitleIdle;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleReset() {
    stopLiveSession();
    stopTtsAudio();
    setNotice(null);
    setMessages([createWelcomeMessage(lang)]);
    setSuggestions(copy.starters);
    setInput("");
  }

  function handleOpenSupport() {
    stopLiveSession();
    stopTtsAudio();
    setOpen(false);
    openSupportModal({ source: "ai-assistant", route: pathname || "/" });
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={copy.fabLabel}
          className={`group fixed bottom-[132px] sm:bottom-[82px] z-40 flex flex-col items-center gap-1 transition-transform hover:scale-105 active:scale-95 ${
            isBottomActionPage ? "left-4 sm:left-6" : "right-4 sm:right-6"
          }`}
        >
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-orange-400 via-primary to-orange-600 shadow-xl ring-4 ring-primary/20 transition-shadow group-hover:ring-primary/35">
            <RobotMascot state="idle" className="h-11 w-11 drop-shadow-sm" />
            <span
              aria-hidden="true"
              className="absolute -right-0.5 -top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow"
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            </span>
          </div>
          <span className="rounded-full border border-line bg-card/95 px-2.5 py-0.5 text-[10px] font-bold tracking-tight text-ink shadow-md backdrop-blur-sm">
            {copy.fabBadge}
          </span>
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={copy.title}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex h-[min(570px,calc(100dvh-2rem))] sm:w-[410px] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line bg-bg/90 px-3.5 py-2.5 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 shadow-sm">
                <RobotMascot state={mascotState} className="h-9 w-9" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{copy.title}</p>
                <p className="flex items-center gap-1.5 truncate text-[11px] text-muted">
                  <span
                    aria-hidden="true"
                    className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                      liveStatus === "active"
                        ? liveSpeaking
                          ? "bg-emerald-500 animate-pulse"
                          : "bg-sky-500 animate-ping"
                        : liveStatus === "connecting" || loading || Boolean(ttsLoadingId)
                          ? "bg-amber-500 animate-pulse"
                          : "bg-emerald-500"
                    }`}
                  />
                  <span className="truncate">{subtitleText}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void startLiveSession()}
                aria-label={liveStatus === "off" ? copy.liveStart : copy.liveStop}
                title={liveStatus === "off" ? copy.liveStart : copy.liveStop}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  liveStatus !== "off"
                    ? "border-rose-500 bg-rose-500 text-white shadow-sm"
                    : "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
                }`}
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
                <span>{liveStatus === "off" ? copy.liveBtnLabel : copy.stopMsg}</span>
              </button>

              {liveStatus === "off" && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !voiceAutoPlay;
                    setVoiceAutoPlay(next);
                    if (!next) stopTtsAudio();
                  }}
                  title={copy.voiceToggleTitle}
                  aria-label={copy.voiceToggleTitle}
                  aria-pressed={voiceAutoPlay}
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                    voiceAutoPlay
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-line bg-card text-muted hover:text-ink"
                  }`}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-3.5 w-3.5"
                  >
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    {voiceAutoPlay ? (
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    ) : (
                      <line x1="22" y1="9" x2="16" y2="15" />
                    )}
                  </svg>
                </button>
              )}

              <button
                type="button"
                onClick={handleReset}
                title={copy.resetBtn}
                aria-label={copy.resetBtn}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-line/40 hover:text-ink transition-colors"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-3.5 w-3.5"
                >
                  <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={copy.closeBtn}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted hover:bg-line/40 hover:text-ink transition-colors"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="h-4 w-4"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
          </header>

          {liveStatus !== "off" && (
            <div className="flex items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2 text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    liveStatus === "connecting"
                      ? "bg-amber-500 animate-pulse"
                      : liveSpeaking
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-sky-500 animate-ping"
                  }`}
                />
                <span className="truncate">
                  {liveStatus === "connecting"
                    ? copy.subtitleLiveConnecting
                    : copy.liveBanner}
                </span>
              </div>
              <button
                type="button"
                onClick={stopLiveSession}
                className="shrink-0 rounded-full bg-rose-500 px-2.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-600 transition-colors"
              >
                {copy.stopMsg}
              </button>
            </div>
          )}

          <div
            ref={listRef}
            className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5 text-[13px] leading-relaxed"
          >
            {messages.map((msg) => {
              const isThisSpeaking = speakingId === msg.id;
              const isThisLoadingAudio = ttsLoadingId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[90%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 ${
                      msg.role === "user"
                        ? "rounded-br-sm bg-primary text-white"
                        : "rounded-bl-sm border border-line/80 bg-bg text-ink"
                    }`}
                  >
                    {msg.content}
                  </div>

                  {msg.role === "assistant" && (
                    <div className="mt-1.5 flex max-w-[92%] flex-wrap items-center gap-1.5">
                      {liveStatus === "off" && (
                        <button
                          type="button"
                          disabled={isThisLoadingAudio}
                          onClick={() =>
                            isThisSpeaking
                              ? stopTtsAudio()
                              : void playGeminiSpeech(msg.id, msg.content)
                          }
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-60 ${
                            isThisSpeaking
                              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "border-line bg-bg text-muted hover:border-primary/40 hover:text-ink"
                          }`}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="h-3 w-3"
                          >
                            {isThisSpeaking ? (
                              <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
                            ) : (
                              <>
                                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                              </>
                            )}
                          </svg>
                          <span>
                            {isThisLoadingAudio
                              ? copy.loadingAudioMsg
                              : isThisSpeaking
                                ? copy.stopMsg
                                : copy.listenMsg}
                          </span>
                        </button>
                      )}

                      {msg.links?.map((link) => (
                        <Link
                          key={`${msg.id}-${link.href}`}
                          href={link.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-0.5 text-[11px] font-medium text-primary hover:border-primary/50 hover:bg-primary/5 transition-colors"
                        >
                          <span>{link.label}</span>
                          <span aria-hidden="true">-&gt;</span>
                        </Link>
                      ))}

                      {msg.suggestSupport && (
                        <button
                          type="button"
                          onClick={handleOpenSupport}
                          className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/15 transition-colors"
                        >
                          {copy.supportBtn}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-line/80 bg-bg px-3.5 py-2 text-xs text-muted">
                  {copy.thinking}
                </div>
              </div>
            )}
          </div>

          {notice && (
            <div className="border-t border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {notice}
            </div>
          )}

          {suggestions.length > 0 && !loading && liveStatus === "off" && (
            <div className="border-t border-line/70 bg-bg/50 px-3 py-2">
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="rounded-full border border-line bg-card px-2.5 py-1 text-left text-[11px] font-medium text-ink hover:border-primary/50 hover:text-primary transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 border-t border-line bg-card px-3 py-2.5"
          >
            <button
              type="button"
              onClick={() => void startLiveSession()}
              disabled={loading}
              title={liveStatus === "off" ? copy.liveStart : copy.liveStop}
              aria-label={liveStatus === "off" ? copy.liveStart : copy.liveStop}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all disabled:opacity-50 ${
                liveStatus !== "off"
                  ? "border-rose-500 bg-rose-500 text-white shadow-md ring-4 ring-rose-500/25"
                  : "border-line bg-bg text-ink hover:border-primary/60 hover:text-primary"
              }`}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            </button>

            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={600}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                liveStatus === "active" ? copy.placeholderLive : copy.placeholder
              }
              aria-label={copy.placeholder}
              disabled={loading}
              className="min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-60"
            />

            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-xl bg-primary px-3 text-xs font-semibold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copy.send}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
