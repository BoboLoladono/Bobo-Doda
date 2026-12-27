"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { useT, type Lang } from "@/lib/i18n";
import { isAdminSurfaceHost } from "@/lib/admin-routes";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "bd_pwa_install_dismissed_until";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const COPY: Record<
  Lang,
  {
    title: string;
    subtitle: string;
    iosSubtitle: string;
    install: string;
    installed: string;
    close: string;
  }
> = {
  uz: {
    title: "Bobololadono ilovasi",
    subtitle: "Telefonga yoki kompyuterga ilova qilib o‘rnating — tez va qulay kirish.",
    iosSubtitle: "O‘rnatish: pastdagi Ulashish (↑) tugmasini bosib «Ekraningizga qo‘shish»ni tanlang.",
    install: "O‘rnatish",
    installed: "Ilova muvaffaqiyatli o‘rnatildi!",
    close: "Yopish",
  },
  ru: {
    title: "Приложение Bobololadono",
    subtitle: "Установите на телефон или компьютер для быстрого запуска как отдельное приложение.",
    iosSubtitle: "Установка: нажмите «Поделиться» (↑) и выберите «На экран «Домой».",
    install: "Установить",
    installed: "Приложение успешно установлено!",
    close: "Закрыть",
  },
  en: {
    title: "Bobololadono App",
    subtitle: "Install on your phone or desktop for fast, standalone app access.",
    iosSubtitle: "Install: tap Share (↑) and choose «Add to Home Screen».",
    install: "Install",
    installed: "App installed successfully!",
    close: "Close",
  },
};

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function isDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    return Boolean(raw && Number(raw) > Date.now());
  } catch {
    return false;
  }
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const isInApp = /Instagram|FBAN|FBAV|Telegram/i.test(ua);
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return isIos && isSafari && !isInApp;
}

/**
 * Smart PWA install prompt for desktop/Android (`beforeinstallprompt`) and iOS Safari.
 * Hidden automatically when already installed, in admin surfaces, or dismissed within 7 days.
 */
export function PwaInstallPrompt() {
  const pathname = usePathname();
  const { lang } = useT();
  const { toast } = useToast();

  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isStandaloneMode() || isDismissedRecently()) return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setVisible(false);
      toast(COPY[lang].installed, "success");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    let iosTimer: ReturnType<typeof setTimeout> | undefined;
    if (isIosSafariBrowser()) {
      iosTimer = setTimeout(() => {
        setIosHint(true);
        setVisible(true);
      }, 1500);
    }

    return () => {
      if (iosTimer) clearTimeout(iosTimer);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, [lang, toast]);

  const isBusyPage =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/rahbariyat") ||
    pathname.startsWith("/google-callback") ||
    pathname.includes("/yangi") ||
    pathname.includes("/taklif") ||
    pathname.includes("/settings/royxat") ||
    pathname.includes("/contracts/") ||
    pathname.includes("/billing") ||
    isAdminSurfaceHost();

  if (!visible || isBusyPage) {
    return null;
  }

  function handleDismiss() {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now() + DISMISS_TTL_MS));
    } catch {
      /* ignore storage errors */
    }
  }

  async function handleInstall() {
    if (!deferredPrompt || installing) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setVisible(false);
        setDeferredPrompt(null);
      } else {
        handleDismiss();
      }
    } finally {
      setInstalling(false);
    }
  }

  const text = COPY[lang] ?? COPY.uz;

  return (
    <div
      role="region"
      aria-label={text.title}
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:w-[360px] z-40 rounded-2xl border border-line bg-card/95 backdrop-blur-md p-3.5 shadow-xl"
    >
      <div className="flex items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icon-192.png"
          alt="Bobololadono"
          className="h-11 w-11 shrink-0 rounded-xl border border-line bg-white object-contain p-0.5"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="font-heading text-sm font-bold text-ink leading-snug">{text.title}</p>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label={text.close}
              className="rounded-lg p-1 text-muted hover:bg-surface hover:text-ink transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
          <p className="mt-1 text-xs text-muted leading-relaxed">
            {iosHint && !deferredPrompt ? text.iosSubtitle : text.subtitle}
          </p>
          {deferredPrompt && (
            <div className="mt-2.5 flex items-center gap-2">
              <Button size="sm" loading={installing} onClick={handleInstall}>
                {text.install}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
