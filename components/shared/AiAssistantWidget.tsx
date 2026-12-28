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

/* Web Speech API turlari (strict TypeScript uchun lokal interfeys). */
interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

const SPEECH_LANG_MAP: Record<Lang, string> = {
  uz: "uz-UZ",
  ru: "ru-RU",
  en: "en-US",
};

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/\(\/[^)]+\)/g, "")
    .replace(/[•*#`]/g, " ")
    .replace(/\n+/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickVoiceForLang(
  voices: SpeechSynthesisVoice[],
  lang: Lang
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;
  const targets =
    lang === "uz"
      ? ["uz-UZ", "uz", "tr-TR", "tr", "ru-RU"]
      : lang === "ru"
        ? ["ru-RU", "ru"]
        : ["en-US", "en-GB", "en"];

  for (const prefix of targets) {
    const match = voices.find((v) =>
      v.lang.toLowerCase().startsWith(prefix.toLowerCase())
    );
    if (match) return match;
  }
  return voices[0] ?? null;
}

const COPY: Record<
  Lang,
  {
    fabLabel: string;
    fabBadge: string;
    title: string;
    subtitleIdle: string;
    subtitleListening: string;
    subtitleThinking: string;
    subtitleSpeaking: string;
    welcome: string;
    placeholder: string;
    placeholderListening: string;
    send: string;
    thinking: string;
    voiceOn: string;
    voiceOff: string;
    voiceToggleTitle: string;
    micStart: string;
    micStop: string;
    listenMsg: string;
    stopMsg: string;
    micUnsupported: string;
    micDenied: string;
    micNoSpeech: string;
    ttsUnsupported: string;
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
    subtitleIdle: "Yozing yoki gapiring • 24/7",
    subtitleListening: "Tinglayapman, gapiring...",
    subtitleThinking: "Javob tayyorlanmoqda...",
    subtitleSpeaking: "Ovozli javob bermoqda...",
    welcome:
      "Assalomu alaykum! Men Bobo AI yordamchiman. Savolingizni yozib yuboring yoki mikrofon tugmasini bosib ovozli so'rang — men yozma ham, ovozda ham javob beraman.",
    placeholder: "Yozing yoki mikrofonni bosing...",
    placeholderListening: "Gapiring... tinglayapman",
    send: "Yuborish",
    thinking: "O'ylayapman...",
    voiceOn: "Ovozli",
    voiceOff: "Ovoz o'chiq",
    voiceToggleTitle: "AI javoblarini ovoz chiqarib o'qish",
    micStart: "Ovoz bilan savol berish",
    micStop: "Mikrofonni to'xtatish",
    listenMsg: "Tinglash",
    stopMsg: "To'xtatish",
    micUnsupported:
      "Bu brauzerda ovozli kiritish ishlamaydi — savolingizni yozib yuborishingiz mumkin.",
    micDenied:
      "Mikrofonga ruxsat berilmadi. Brauzer sozlamasidan ruxsat bering yoki matn orqali yozing.",
    micNoSpeech: "Ovoz eshitilmadi. Mikrofonni qayta bosib gapiring.",
    ttsUnsupported: "Ushbu brauzerda ovoz chiqarish qo'llab-quvvatlanmaydi.",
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
    subtitleIdle: "Пишите или говорите • 24/7",
    subtitleListening: "Слушаю, говорите...",
    subtitleThinking: "Готовлю ответ...",
    subtitleSpeaking: "Озвучиваю ответ...",
    welcome:
      "Здравствуйте! Я робот-помощник Bobo AI. Напишите вопрос или нажмите на микрофон, чтобы спросить голосом — отвечу и текстом, и голосом.",
    placeholder: "Напишите или нажмите микрофон...",
    placeholderListening: "Говорите... слушаю",
    send: "Отправить",
    thinking: "Думаю...",
    voiceOn: "Голос вкл",
    voiceOff: "Без звука",
    voiceToggleTitle: "Озвучивать ответы AI голосом",
    micStart: "Задать вопрос голосом",
    micStop: "Остановить микрофон",
    listenMsg: "Озвучить",
    stopMsg: "Стоп",
    micUnsupported:
      "Голосовой ввод не поддерживается этим браузером — напишите вопрос текстом.",
    micDenied:
      "Доступ к микрофону запрещён. Разрешите его в настройках браузера или введите текст.",
    micNoSpeech: "Речь не распознана. Нажмите микрофон и скажите ещё раз.",
    ttsUnsupported: "Озвучивание текста не поддерживается в этом браузере.",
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
    subtitleIdle: "Type or speak • 24/7",
    subtitleListening: "Listening, speak now...",
    subtitleThinking: "Preparing answer...",
    subtitleSpeaking: "Speaking answer...",
    welcome:
      "Hello! I'm Bobo AI. Type your question or tap the mic to speak — I can answer in both text and voice.",
    placeholder: "Type or tap the mic...",
    placeholderListening: "Listening... speak now",
    send: "Send",
    thinking: "Thinking...",
    voiceOn: "Voice on",
    voiceOff: "Muted",
    voiceToggleTitle: "Read AI replies aloud",
    micStart: "Speak your question",
    micStop: "Stop listening",
    listenMsg: "Listen",
    stopMsg: "Stop",
    micUnsupported:
      "Voice input isn't supported in this browser — please type your question.",
    micDenied:
      "Microphone permission was denied. Allow mic access in browser settings or type below.",
    micNoSpeech: "Didn't catch any speech. Tap the mic and try again.",
    ttsUnsupported: "Voice playback is not supported in this browser.",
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
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voiceAutoPlay, setVoiceAutoPlay] = useState(true);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(lang),
  ]);
  const [suggestions, setSuggestions] = useState<string[]>(() => COPY[lang].starters);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const msgSeqRef = useRef(0);
  const sendMessageRef = useRef<(rawText: string, fromVoice?: boolean) => Promise<void>>(
    async () => {}
  );

  const isAdmin =
    !mounted ||
    !pathname ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/rahbariyat") ||
    pathname.startsWith("/google-callback") ||
    isAdminSurfaceHost();

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const speakText = useCallback(
    (msgId: string, rawContent: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceNotice(COPY[lang].ttsUnsupported);
        return;
      }

      const cleaned = cleanTextForSpeech(rawContent);
      if (!cleaned) return;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.lang = SPEECH_LANG_MAP[lang];
      utterance.rate = 1;

      const voices = window.speechSynthesis.getVoices();
      const matched = pickVoiceForLang(voices, lang);
      if (matched) utterance.voice = matched;

      utterance.onstart = () => setSpeakingId(msgId);
      utterance.onend = () =>
        setSpeakingId((prev) => (prev === msgId ? null : prev));
      utterance.onerror = () =>
        setSpeakingId((prev) => (prev === msgId ? null : prev));

      setSpeakingId(msgId);
      window.speechSynthesis.speak(utterance);
    },
    [lang]
  );

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        return [createWelcomeMessage(lang)];
      }
      return prev;
    });
    setSuggestions(COPY[lang].starters);
    setVoiceNotice(null);
  }, [lang]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open, loading]);

  useEffect(() => {
    if (!open) {
      stopListening();
      stopSpeaking();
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
  }, [open, stopListening, stopSpeaking]);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const sendMessage = useCallback(
    async (rawText: string, fromVoice = false) => {
      const trimmed = rawText.trim();
      if (!trimmed || loading) return;

      stopSpeaking();
      setVoiceNotice(null);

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

        if (voiceAutoPlay || fromVoice) {
          speakText(msgId, data.reply);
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
    [lang, loading, messages, pathname, speakText, stopSpeaking, voiceAutoPlay]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  const toggleListening = useCallback(() => {
    if (listening) {
      stopListening();
      return;
    }

    stopSpeaking();
    setVoiceNotice(null);

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNotice(COPY[lang].micUnsupported);
      return;
    }

    try {
      const recognition = new Ctor();
      recognition.lang = SPEECH_LANG_MAP[lang];
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      let finalTranscript = "";
      let submitted = false;

      recognition.onresult = (ev) => {
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
          const piece = ev.results[i]?.[0]?.transcript ?? "";
          if (ev.results[i]?.isFinal) {
            finalTranscript += `${piece} `;
          } else {
            interim += piece;
          }
        }
        const combined = (finalTranscript || interim).trim();
        if (combined) setInput(combined);

        const cleanFinal = finalTranscript.trim();
        if (cleanFinal && !submitted) {
          submitted = true;
          recognition.stop();
          void sendMessageRef.current(cleanFinal, true);
        }
      };

      recognition.onerror = (ev) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setVoiceNotice(COPY[lang].micDenied);
        } else if (ev.error === "no-speech") {
          setVoiceNotice(COPY[lang].micNoSpeech);
        } else if (ev.error !== "aborted") {
          setVoiceNotice(COPY[lang].micNoSpeech);
        }
        setListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      setListening(true);
      recognition.start();
    } catch {
      setVoiceNotice(COPY[lang].micUnsupported);
      setListening(false);
      recognitionRef.current = null;
    }
  }, [lang, listening, stopListening, stopSpeaking]);

  if (isAdmin) return null;

  const copy = COPY[lang];
  const isBottomActionPage =
    /\/(my-jobs\/yangi|services\/yangi|settings\/royxat|taklif|billing|contracts\/)/.test(
      pathname
    );

  const mascotState: MascotState = listening
    ? "listening"
    : loading
      ? "thinking"
      : speakingId
        ? "speaking"
        : "idle";

  const subtitleText = listening
    ? copy.subtitleListening
    : loading
      ? copy.subtitleThinking
      : speakingId
        ? copy.subtitleSpeaking
        : copy.subtitleIdle;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (listening) stopListening();
    void sendMessage(input, false);
  }

  function handleReset() {
    stopListening();
    stopSpeaking();
    setVoiceNotice(null);
    setMessages([createWelcomeMessage(lang)]);
    setSuggestions(copy.starters);
    setInput("");
  }

  function handleOpenSupport() {
    stopListening();
    stopSpeaking();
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
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex h-[min(560px,calc(100dvh-2rem))] sm:w-[400px] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-2xl"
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
                      listening
                        ? "bg-sky-500 animate-ping"
                        : speakingId
                          ? "bg-emerald-500 animate-pulse"
                          : loading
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
                onClick={() => {
                  const next = !voiceAutoPlay;
                  setVoiceAutoPlay(next);
                  if (!next) stopSpeaking();
                }}
                title={copy.voiceToggleTitle}
                aria-label={copy.voiceToggleTitle}
                aria-pressed={voiceAutoPlay}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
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
                    <>
                      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                    </>
                  ) : (
                    <line x1="22" y1="9" x2="16" y2="15" />
                  )}
                </svg>
                <span className="hidden sm:inline">
                  {voiceAutoPlay ? copy.voiceOn : copy.voiceOff}
                </span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                title={copy.resetBtn}
                aria-label={copy.resetBtn}
                className="rounded-lg px-2 py-1 text-xs font-medium text-muted hover:bg-line/40 hover:text-ink transition-colors"
              >
                {copy.resetBtn}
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

          <div
            ref={listRef}
            className="flex-1 space-y-3 overflow-y-auto px-3.5 py-3.5 text-[13px] leading-relaxed"
          >
            {messages.map((msg) => {
              const isThisSpeaking = speakingId === msg.id;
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
                      <button
                        type="button"
                        onClick={() =>
                          isThisSpeaking
                            ? stopSpeaking()
                            : speakText(msg.id, msg.content)
                        }
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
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
                        <span>{isThisSpeaking ? copy.stopMsg : copy.listenMsg}</span>
                      </button>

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

          {voiceNotice && (
            <div className="border-t border-amber-500/30 bg-amber-500/10 px-3.5 py-1.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
              {voiceNotice}
            </div>
          )}

          {suggestions.length > 0 && !loading && (
            <div className="border-t border-line/70 bg-bg/50 px-3 py-2">
              <div className="flex flex-wrap gap-1.5">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q, false)}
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
              onClick={toggleListening}
              disabled={loading}
              title={listening ? copy.micStop : copy.micStart}
              aria-label={listening ? copy.micStop : copy.micStart}
              className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-all disabled:opacity-50 ${
                listening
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
              placeholder={listening ? copy.placeholderListening : copy.placeholder}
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
