import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable/index";
import { BANNED_MESSAGE, GENERIC_SIGNIN_MESSAGE, isBannedError } from "@/lib/auth-errors";
import { enforceBanCheck } from "@/lib/ban-guard";
import { useI18n } from "@/lib/i18n";


export function SignInDialog({
  open,
  onOpenChange,
  reason,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reason: "watch" | "upload";
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();

  const signIn = async () => {
    setBusy(true);
    setError(null);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });

    if (result.error) {
      setError(isBannedError(result.error) ? BANNED_MESSAGE : GENERIC_SIGNIN_MESSAGE);

      setBusy(false);
      return;
    }
    if (result.redirected) return;

    if (await enforceBanCheck()) {
      setError(BANNED_MESSAGE);
      setBusy(false);
      return;
    }

    setBusy(false);
    onOpenChange(false);
  };


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm border-border bg-popover text-popover-foreground">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">{t("signin.title")}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          {reason === "upload" ? t("signin.upload") : t("signin.watch")}
        </p>
        <Button variant="google" className="mt-2 w-full" onClick={signIn} disabled={busy}>
          <GoogleMark />
          {busy ? t("signin.connecting") : t("signin.google")}
        </Button>
        {error && <p className="text-center text-xs text-destructive">{error}</p>}
        <p className="text-center text-xs text-muted-foreground">{t("signin.keepBrowsing")}</p>
      </DialogContent>
    </Dialog>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-4" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.6 30.2.5 24 .5 14.6.5 6.5 5.9 2.6 13.7l7.8 6.1C12.3 13.8 17.6 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.5 24.5c0-1.6-.1-2.8-.4-4.1H24v8.4h12.7c-.3 2.1-1.6 5.2-4.6 7.3l7.6 5.9c4.5-4.2 6.8-10.3 6.8-17.5z"
      />
      <path
        fill="#FBBC05"
        d="M10.4 28.4c-.5-1.4-.8-2.9-.8-4.4s.3-3 .8-4.4l-7.8-6.1C1 16.6 0 20.2 0 24s1 7.4 2.6 10.5l7.8-6.1z"
      />
      <path
        fill="#34A853"
        d="M24 47.5c6.2 0 11.4-2 15.2-5.5l-7.6-5.9c-2 1.4-4.7 2.4-7.6 2.4-6.4 0-11.7-4.3-13.6-10.1l-7.8 6.1C6.5 42.1 14.6 47.5 24 47.5z"
      />
    </svg>
  );
}
