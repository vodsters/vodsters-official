import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/lib/i18n";
import {
  CONSENT_VERSION,
  getMyVerification,
  getPendingStage,
  logGateOpened,
  pollMyVerification,
  startVerification,
  type MyVerificationState,
} from "@/lib/verification.functions";


/** Placeholder support address for review/ban questions — replace with the real one. */
const SUPPORT_EMAIL = "santiago@vodsters.com";

/**
 * The identity-verification gate shown instead of the upload box while the
 * signed-in user is neither approved nor exempt. The server re-checks every
 * upload independently, so this screen is guidance, not the boundary.
 */
export function VerificationGate({
  initial,
  onApproved,
}: {
  initial: MyVerificationState;
  onApproved: () => void;
}) {
  const { t, lang } = useI18n();
  const fetchState = useServerFn(getMyVerification);
  const pollState = useServerFn(pollMyVerification);
  const fetchPendingStage = useServerFn(getPendingStage);
  const start = useServerFn(startVerification);


  const [state, setState] = useState<MyVerificationState>(initial);
  const [consented, setConsented] = useState(false);
  const [starting, setStarting] = useState(false);
  const [failed, setFailed] = useState(false);
  const logOpen = useServerFn(logGateOpened);

  // Funnel: record that this person reached the gate, once per mount.
  const loggedOpen = useRef(false);
  useEffect(() => {
    if (loggedOpen.current) return;
    loggedOpen.current = true;
    void logOpen({ data: undefined as never }).catch(() => {});
  }, [logOpen]);

  // The moment the user is cleared, hand control back to the upload box.
  useEffect(() => {
    if (state.canUpload) onApproved();
  }, [state.canUpload, onApproved]);

  // While pending (e.g. just back from Didit), keep polling until the
  // webhook lands and flips the status. Before polling starts, one Didit
  // lookup tells us whether they actually submitted — an open-but-unfinished
  // session gets a "finish your verification" screen instead of a spinner,
  // and dead sessions converge to expired.
  useEffect(() => {
    if (state.status !== "pending") return;
    let stopped = false;
    if (state.pendingStage === "unknown") {
      void fetchPendingStage()
        .then((next) => {
          if (!stopped) setState(next);
        })
        .catch(() => {
          /* transient — fall back to the checking screen */
        });
    }
    const timer = setInterval(() => {
      void pollState()
        .then((next) => {
          if (stopped) return;
          // The database-only poll doesn't know the Didit stage, so keep the
          // stage/resume link we already resolved while still pending —
          // otherwise the screen flickers back to the spinner every 4s.
          setState((prev) =>
            next.status === "pending" && prev.status === "pending"
              ? { ...next, pendingStage: prev.pendingStage, resumeUrl: prev.resumeUrl }
              : next,
          );
        })
        .catch(() => {
          /* transient — keep polling */
        });
    }, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [state.status, state.pendingStage, pollState, fetchPendingStage]);


  const beginVerification = useCallback(async () => {
    setStarting(true);
    setFailed(false);
    try {
      // `?upload=1` makes the your-videos page auto-open the upload box on
      // return, so the user lands straight on "checking your verification".
      const callback = `${window.location.origin}${window.location.pathname}?upload=1`;
      const next = await start({
        data: { consentVersion: CONSENT_VERSION, callback, language: lang },
      });
      const url = next.startUrl ?? next.resumeUrl;
      if (url) {
        window.location.href = url;
        return;
      }
      setState(next);
    } catch {
      setFailed(true);
    }
    setStarting(false);
  }, [start, lang]);

  const retry = useCallback(() => {
    setFailed(false);
    void fetchState()
      .then(setState)
      .catch(() => setFailed(true));
  }, [fetchState]);

  // ---------- Panel layouts ----------

  if (state.status === "pending") {
    // Open session the user never submitted: no spinner — they still have
    // work to do at Didit, we're not waiting for a result.
    const unfinished = state.pendingStage === "unfinished";
    return (
      <GateShell>
        <div className="flex flex-col items-center gap-3 text-center">
          {!unfinished && <Loader2 className="size-10 animate-spin text-muted-foreground" />}
          {unfinished ? (
            <>
              <p className="font-display text-lg text-foreground">{t("verify.unfinishedTitle")}</p>
              <p className="max-w-md text-sm text-muted-foreground">{t("verify.unfinishedBody")}</p>
            </>
          ) : (
            <>
              <p className="font-display text-lg text-foreground">{t("verify.checking")}</p>
              <p className="max-w-md text-sm text-muted-foreground">{t("verify.checkingBody")}</p>
            </>
          )}
          <Button
            variant="secondary"
            className="mt-2 rounded-full"
            disabled={starting}
            onClick={() => void beginVerification()}
          >
            {starting ? t("verify.starting") : t("verify.resume")}
          </Button>
          {failed && <p className="text-xs text-red-400">{t("verify.errorBody")}</p>}
        </div>
      </GateShell>
    );
  }


  if (state.status === "needs_review") {
    return (
      <GateShell>
        <div className="flex flex-col items-center gap-3 text-center">
          <ShieldAlert className="size-10 text-amber-400" />
          <p className="font-display text-lg text-foreground">{t("verify.reviewTitle")}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {t("verify.reviewBody")}
          </p>
          <p className="text-sm text-muted-foreground">
            {t("verify.contact")}{" "}
            <a className="text-primary underline underline-offset-2" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </GateShell>
    );
  }

  if (state.status === "identity_banned") {
    return (
      <GateShell>
        <div className="flex flex-col items-center gap-3 text-center">
          <ShieldAlert className="size-10 text-red-400" />
          <p className="font-display text-lg text-foreground">{t("verify.bannedTitle")}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t("verify.bannedBody")}</p>
          <p className="text-sm text-muted-foreground">
            {t("verify.contact")}{" "}
            <a className="text-primary underline underline-offset-2" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
          </p>
        </div>
      </GateShell>
    );
  }

  if (failed) {
    return (
      <GateShell>
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="font-display text-lg text-foreground">{t("verify.errorTitle")}</p>
          <p className="max-w-md text-sm text-muted-foreground">{t("verify.errorBody")}</p>
          <Button variant="secondary" className="mt-2 rounded-full" onClick={retry}>
            {t("verify.retry")}
          </Button>
        </div>
      </GateShell>
    );
  }

  // not_started, expired and rejected (attempts left) all reach the consent
  // step; rejected adds a note about the previous attempt.
  const rejected = state.status === "rejected";
  return (
    <GateShell>
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-2">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary">
            <ShieldCheck className="size-5 text-foreground" />
          </span>
          <p className="font-display text-lg text-foreground">{t("verify.gateTitle")}</p>
        </div>

        <p className="text-sm text-muted-foreground">{t("verify.intro")}</p>
        <p className="text-sm text-muted-foreground">{t("verify.consentBody")}</p>

        {rejected && <p className="text-sm text-amber-400">{t("verify.rejectedNote")}</p>}

        <p className="text-sm text-muted-foreground">
          {t("verify.age")}{" "}
          <a href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
            {t("verify.privacy")}
          </a>
        </p>

        <label className="flex items-start gap-3 text-sm text-foreground">
          <Checkbox
            checked={consented}
            onCheckedChange={(checked) => setConsented(checked === true)}
            className="mt-0.5"
          />
          <span>{t("verify.consentCheckbox")}</span>
        </label>

        <Button
          variant="secondary"
          className="rounded-full bg-foreground text-background hover:bg-foreground/90"
          disabled={!consented || starting}
          onClick={() => void beginVerification()}
        >
          {starting ? t("verify.starting") : t("verify.start")}
        </Button>
        {failed && <p className="text-center text-xs text-red-400">{t("verify.errorBody")}</p>}
      </div>
    </GateShell>
  );
}

function GateShell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-[280px] items-center justify-center px-4 py-6 sm:min-h-[380px] sm:px-6 sm:py-10">{children}</div>;
}
