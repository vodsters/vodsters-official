import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, Check, ChevronDown, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setSubscriptionNotify } from "@/lib/subscriptions.functions";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function SubscribeButton({
  creatorId,
  subscribed,
  notify,
  pending,
  onToggle,
  size,
  className,
}: {
  creatorId: string;
  subscribed: boolean;
  notify: "all" | "none";
  pending: boolean;
  onToggle: () => void;
  size?: "sm" | "default";
  className?: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const notifyMutation = useMutation({
    mutationFn: setSubscriptionNotify,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["subscription-state", creatorId] }),
  });

  if (!subscribed) {
    return (
      <Button
        size={size}
        onClick={onToggle}
        disabled={pending}
        className={cn("rounded-full bg-foreground text-background hover:bg-foreground/90", className)}
      >
        {t("watch.subscribe")}
      </Button>
    );
  }

  const Icon = notify === "none" ? BellOff : Bell;
  const pick = (value: "all" | "none") => {
    if (value === notify) return;
    queryClient.setQueryData(["subscription-state", creatorId], { subscribed: true, notify: value });
    notifyMutation.mutate({ data: { creatorId, notify: value } });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size={size}
          disabled={pending}
          className={cn("rounded-full bg-secondary text-foreground hover:bg-secondary/80", className)}
        >
          <Icon className="size-4" />
          {t("watch.subscribed")}
          <ChevronDown className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        <DropdownMenuItem onSelect={() => pick("all")}>
          <Bell className="size-4" />
          <span className="flex-1">{t("sub.all")}</span>
          {notify === "all" && <Check className="size-4" />}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => pick("none")}>
          <BellOff className="size-4" />
          <span className="flex-1">{t("sub.none")}</span>
          {notify === "none" && <Check className="size-4" />}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onToggle}>
          <UserMinus className="size-4" />
          <span className="flex-1">{t("sub.unsubscribe")}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
