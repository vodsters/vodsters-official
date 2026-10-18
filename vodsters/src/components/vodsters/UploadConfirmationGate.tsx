import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { acceptUploadConfirmation } from "@/lib/upload-confirmation.functions";
import { useI18n } from "@/lib/i18n";

/** One-time 18+/no-AI confirmation shown before a user's first upload. */
export function UploadConfirmationGate({
  banned,
  onConfirmed,
}: {
  banned: boolean;
  onConfirmed: () => void;
}) {
  const { t } = useI18n();
  const accept = useServerFn(acceptUploadConfirmation);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  if (banned) {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-2 px-6 text-center sm:min-h-[380px]">
        <p className="font-display text-lg font-semibold">{t("confirm.bannedTitle")}</p>
        <p className="text-sm text-muted-foreground">{t("confirm.bannedBody")}</p>
      </div>
    );
  }

  const submit = async () => {
    setSaving(true);
    setError(false);
    try {
      await accept();
      onConfirmed();
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-[280px] flex-col justify-center gap-5 px-4 py-6 sm:min-h-[380px] sm:px-8">
      <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed">
        <Checkbox
          checked={checked}
          onCheckedChange={(v) => setChecked(v === true)}
          className="mt-0.5"
          aria-label={t("confirm.checkbox")}
        />
        <span>{t("confirm.checkbox")}</span>
      </label>
      {error && <p className="text-sm text-destructive">{t("confirm.error")}</p>}
      <Button onClick={() => void submit()} disabled={!checked || saving} className="self-start">
        {saving && <Loader2 className="mr-2 size-4 animate-spin" />}
        {t("confirm.continue")}
      </Button>
    </div>
  );
}
