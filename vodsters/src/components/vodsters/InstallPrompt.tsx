import { useEffect, useState } from "react";
import { X, Share, Download } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const DISMISS_KEY = "vodsters-install-dismissed";
const DISMISS_DAYS = 14;

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isMobileOrTablet(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  if (/Android/.test(ua)) return true;
  // iPadOS 13+ reports as Mac; detect via touch points
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return true;
  return false;
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  // iOS Safari standalone flag
  if ((window.navigator as { standalone?: boolean }).standalone === true) return true;
  return false;
}

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISS_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const isIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  // Safari (not Chrome/Firefox/Edge on iOS, which can't add to home screen the same way either,
  // but only Safari exposes the share-based install flow we instruct for)
  const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return isIos && isSafari;
}

export function InstallPrompt() {
  const [mode, setMode] = useState<"none" | "native" | "ios">("none");
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isMobileOrTablet() || isStandalone() || isDismissedRecently()) return;

    // iOS Safari: no beforeinstallprompt, show instructions
    if (isIosSafari()) {
      setMode("ios");
      return;
    }

    const onPrompt = (event: Event) => {
      event.preventDefault();
      if (isDismissedRecently() || isStandalone()) return;
      setDeferred(event as BeforeInstallPromptEvent);
      setMode("native");
    };
    const onInstalled = () => {
      setMode("none");
      setDeferred(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* storage may be unavailable */
    }
    setMode("none");
  };

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        setMode("none");
      } else {
        dismiss();
      }
    } catch {
      dismiss();
    }
    setDeferred(null);
  };

  if (mode === "none") return null;

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 md:hidden">
      <div className="relative flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 shadow-xl">
        {mode === "native" ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{t("install.title")}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{t("install.body")}</p>
            </div>
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
            >
              <Download className="size-3.5" />
              {t("install.button")}
            </button>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{t("install.title")}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                {t("install.iosBefore")}{" "}
                <Share className="inline size-3.5 text-foreground" aria-hidden="true" />{" "}
                {t("install.iosAfter")}{" "}
                <span className="font-medium text-foreground">{t("install.iosAdd")}</span>.
              </p>
              {/* Arrow pointing down toward Safari's bottom toolbar share button */}
              <svg
                className="absolute bottom-0 left-1/2 h-5 w-8 -translate-x-1/2 translate-y-full text-surface"
                viewBox="0 0 32 20"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M6 0 L26 0 Q26 12 16 18 Q6 12 6 0 Z"
                  fill="currentColor"
                  stroke="none"
                />
              </svg>
            </div>
          </>
        )}
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("install.dismiss")}
          className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}
