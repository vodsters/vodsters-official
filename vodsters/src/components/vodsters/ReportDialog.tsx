import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  REPORT_REASONS,
  submitReport,
  type ReportReason,
  type ReportTargetType,
} from "@/lib/reports.functions";
import { useI18n, type TranslationKey } from "@/lib/i18n";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: string;
  podcastId?: string | null;
};

export function ReportDialog({ open, onOpenChange, targetType, targetId, podcastId }: Props) {
  const [reason, setReason] = useState<ReportReason>("spam");
  const [note, setNote] = useState("");
  const report = useServerFn(submitReport);
  const { t } = useI18n();

  useEffect(() => {
    if (open) {
      setReason("spam");
      setNote("");
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: () =>
      report({
        data: {
          targetType,
          targetId,
          podcastId: podcastId ?? null,
          reason,
          note: note.trim() || undefined,
        },
      }),
    onSuccess: (result) => {
      onOpenChange(false);
      toast.success(result.duplicate ? t("report.duplicate") : t("report.thanks"));
    },
    onError: () => toast.error(t("report.failed")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {targetType === "video" ? t("report.titleVideo") : t("report.titleComment")}
          </DialogTitle>
          <DialogDescription>{t("report.description")}</DialogDescription>
        </DialogHeader>

        <RadioGroup
          value={reason}
          onValueChange={(next) => setReason(next as ReportReason)}
          className="gap-2"
        >
          {REPORT_REASONS.map((item) => (
            <div key={item.value} className="flex items-center gap-3">
              <RadioGroupItem value={item.value} id={`reason-${targetId}-${item.value}`} />
              <Label
                htmlFor={`reason-${targetId}-${item.value}`}
                className="text-sm font-normal text-foreground"
              >
                {t(`report.reason.${item.value}` as TranslationKey)}
              </Label>
            </div>
          ))}
        </RadioGroup>

        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder={t("report.notePlaceholder")}
          className="resize-none"
        />

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {t("report.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
