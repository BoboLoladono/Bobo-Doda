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
import { useSupportModal } from "./SupportModalProvider";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: AssistantLink[];
  suggestSupport?: boolean;
}

const COPY: Record<
  Lang,
  {
    fabLabel: string;
    title: string;
    subtitle: string;
    welcome: string;
    placeholder: string;
    send: string;
    thinking: string;
    supportBtn: string;
    resetBtn: string;
    closeBtn: string;
    errorFallback: string;
    starters: string[];
  }
> = {
  uz: {
    fabLabel: "AI Yordamchi",
    title: "Bobo AI yordamchi",
    subtitle: "24/7 tezkor platforma yordamchisi",
    welcome:
      "Assalomu alaykum! Bobololadono platformasi bo'yicha istalgan savolingizni bering: ro'yxatdan o'tish, buyurtma berish, mutaxassis bo'lish, Payme/bank to'lovi yoki pul yechish.",
    placeholder: "Savolingizni yozing...",
    send: "Yuborish",
    thinking: "Javob tayyorlanmoqda...",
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
    fabLabel: "AI Помощник",
    title: "Bobo AI помощник",
    subtitle: "Быстрая помощь 24/7",
    welcome:
      "Здравствуйте! Задайте любой вопрос о платформе Bobololadono: регистрация, заказы, работа специалистом, оплата через Payme/банк или вывод средств.",
    placeholder: "Напишите вопрос...",
    send: "Отправить",
    thinking: "Готовлю ответ...",
    supportBtn: "Написать оператору",
    resetBtn: "Сбросить",
    closeBtn: "Закрыть",
    errorFallback:
      "Произошёл временный сбой сети. Попробуйте ещё раз или напишите живому оператору.",
    starters: [
      "Как работает платформа?",
      "Как зарегистрироваться?",
      "Как работает оплата и эскроу?",
      "Как стать специалистом?",
    ],
  },
  en: {
    fabLabel: "AI Assistant",
    title: "Bobo AI Assistant",
    subtitle: "Instant 24/7 platform guide",
    welcome:
      "Hello! Ask me anything about Bobololadono: signing up, posting projects, working as a specialist, Payme/bank payments, escrow, or withdrawals.",
    placeholder: "Ask a question...",
    send: "Send",
    thinking: "Thinking...",
    supportBtn: "Message support",
    resetBtn: "Reset",
    closeBtn: "Close",
    errorFallback:
      "Temporary connection issue. Please try again or reach out to our human support.",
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
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createWelcomeMessage(lang),
  ]);
  const [suggestions, setSuggestions] = useState<string[]>(() => COPY[lang].starters);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const msgSeqRef = useRef(0);

  const isAdmin =
    !mounted ||
    !pathname ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/rahbariyat") ||
    pathname.startsWith("/google-callback") ||
    isAdminSurfaceHost();

  // Til almashsa va suhbat hali boshlanmagan bo'lsa, salomlashish xabarini yangilaymiz.
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === "welcome") {
        return [createWelcomeMessage(lang)];
      }
      return prev;
    });
    setSuggestions(COPY[lang].starters);
  }, [lang]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, open, loading]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [open]);

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || loading) return;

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

        const assistantMsg: ChatMessage = {
          id: `a-${++msgSeqRef.current}`,
          role: "assistant",
          content: data.reply,
          links: data.links,
          suggestSupport: data.suggestSupport,
        };

        setMessages((prev) => [...prev, assistantMsg]);
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setSuggestions(data.suggestions.slice(0, 4));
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
    [lang, loading, messages, pathname]
  );

  if (isAdmin) return null;

  const copy = COPY[lang];
  const isBottomActionPage =
    /\/(my-jobs\/yangi|services\/yangi|settings\/royxat|taklif|billing|contracts\/)/.test(
      pathname
    );

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  function handleReset() {
    setMessages([createWelcomeMessage(lang)]);
    setSuggestions(copy.starters);
    setInput("");
  }

  function handleOpenSupport() {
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
          className={`fixed bottom-[132px] sm:bottom-20 z-40 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-white shadow-lg ring-1 ring-black/10 transition-all hover:brightness-110 active:scale-95 ${
            isBottomActionPage ? "left-4 sm:left-6" : "right-4 sm:right-6"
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
            className="h-4 w-4 shrink-0"
          >
            <path d="M12 3a7 7 0 0 1 7 7v3a4 4 0 0 1-4 4h-1l-3 4v-4H9a4 4 0 0 1-4-4v-3a7 7 0 0 1 7-7Z" />
            <circle cx="9.5" cy="10.5" r="0.8" fill="currentColor" />
            <circle cx="14.5" cy="10.5" r="0.8" fill="currentColor" />
          </svg>
          <span>{copy.fabLabel}</span>
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,0.9)]"
          />
        </button>
      )}

      {open && (
        <section
          role="dialog"
          aria-label={copy.title}
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex h-[min(540px,calc(100dvh-2rem))] sm:w-[390px] flex-col overflow-hidden rounded-2xl border border-line bg-card text-ink shadow-2xl"
        >
          <header className="flex items-center justify-between gap-2 border-b border-line bg-bg/80 px-4 py-3 backdrop-blur-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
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
                  <path d="M12 2v3" />
                  <path d="M5 10a7 7 0 0 1 14 0v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-5Z" />
                  <circle cx="9.5" cy="12" r="1" fill="currentColor" />
                  <circle cx="14.5" cy="12" r="1" fill="currentColor" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{copy.title}</p>
                <p className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span
                    aria-hidden="true"
                    className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
                  />
                  <span>{copy.subtitle}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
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
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3.5 text-[13px] leading-relaxed"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 ${
                    msg.role === "user"
                      ? "rounded-br-sm bg-primary text-white"
                      : "rounded-bl-sm border border-line/80 bg-bg text-ink"
                  }`}
                >
                  {msg.content}
                </div>

                {msg.role === "assistant" &&
                  ((msg.links && msg.links.length > 0) || msg.suggestSupport) && (
                    <div className="mt-1.5 flex max-w-[92%] flex-wrap gap-1.5">
                      {msg.links?.map((link) => (
                        <Link
                          key={`${msg.id}-${link.href}`}
                          href={link.href}
                          onClick={() => setOpen(false)}
                          className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-1 text-[11px] font-medium text-primary hover:border-primary/50 hover:bg-primary/5 transition-colors"
                        >
                          <span>{link.label}</span>
                          <span aria-hidden="true">-&gt;</span>
                        </Link>
                      ))}
                      {msg.suggestSupport && (
                        <button
                          type="button"
                          onClick={handleOpenSupport}
                          className="inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/15 transition-colors"
                        >
                          {copy.supportBtn}
                        </button>
                      )}
                    </div>
                  )}
              </div>
            ))}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-line/80 bg-bg px-3.5 py-2 text-xs text-muted">
                  {copy.thinking}
                </div>
              </div>
            )}
          </div>

          {suggestions.length > 0 && !loading && (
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
            className="flex items-center gap-2 border-t border-line bg-card px-3 py-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              maxLength={600}
              onChange={(e) => setInput(e.target.value)}
              placeholder={copy.placeholder}
              aria-label={copy.placeholder}
              disabled={loading}
              className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-primary focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-3.5 text-xs font-semibold text-white transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {copy.send}
            </button>
          </form>
        </section>
      )}
    </>
  );
}
