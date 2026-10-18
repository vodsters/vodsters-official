import { useState } from "react";
import { Bell, MoreVertical } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  deleteNotification,
  getUnreadNotificationCount,
  listMyNotifications,
  markNotificationsRead,
  setNotificationRead,
  type NotificationItem,
} from "@/lib/notifications.functions";
import { relativeTime } from "@/lib/format";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type Translate } from "@/lib/i18n";

function actorLabel(item: NotificationItem): string {
  return item.actor.handle ? `@${item.actor.handle}` : item.actor.name;
}

function message(item: NotificationItem, t: Translate): string {
  if (item.type === "new_video") {
    return `${item.actor.name} ${t("notif.uploaded")}: "${item.snippet.trim()}"`;
  }
  const verb =
    item.type === "comment"
      ? t("notif.commented")
      : item.type === "reply"
        ? t("notif.replied")
        : t("notif.mentioned");
  const snippet = item.snippet.trim();
  return snippet ? `${actorLabel(item)} ${verb}: "${snippet}"` : `${actorLabel(item)} ${verb}`;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function NotificationsBell({ onSignIn }: { onSignIn?: (() => void) | undefined }) {
  const { isAuthenticated, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const listFn = useServerFn(listMyNotifications);
  const countFn = useServerFn(getUnreadNotificationCount);
  const markAllFn = useServerFn(markNotificationsRead);
  const setReadFn = useServerFn(setNotificationRead);
  const deleteFn = useServerFn(deleteNotification);

  const enabled = !loading && isAuthenticated;

  const { data: unread } = useQuery({
    queryKey: ["notifications", "unread"],
    queryFn: () => countFn(),
    enabled,
    retry: false,
    refetchInterval: 60_000,
  });

  const { data: items } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => listFn(),
    enabled: enabled && open,
    retry: false,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const markAll = useMutation({ mutationFn: markAllFn, onSuccess: invalidate });
  const toggleRead = useMutation({ mutationFn: setReadFn, onSuccess: invalidate });
  const remove = useMutation({ mutationFn: deleteFn, onSuccess: invalidate });

  const unreadCount = unread?.count ?? 0;
  const list = items ?? [];

  const handleOpenChange = (next: boolean) => {
    if (next && !enabled) {
      onSignIn?.();
      return;
    }
    setOpen(next);
    if (next && unreadCount > 0) markAll.mutate({ data: {} });
  };

  const handleClick = (item: NotificationItem) => {
    if (!item.read) toggleRead.mutate({ data: { id: item.id, read: true } });
    setOpen(false);
    void navigate({
      to: "/watch/$id",
      params: { id: item.podcastId },
      ...(item.commentId ? { hash: `comment-${item.commentId}` } : {}),
    });
  };

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t("notif.aria")}
          className="relative grid size-10 place-items-center rounded-full text-foreground transition-colors hover:bg-accent"
        >
          <Bell className="size-5" />
          {enabled && unreadCount > 0 && (
            <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-4 text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[380px] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="border-b border-border px-4 py-3">
          <p className="font-display text-base font-semibold text-foreground">{t("notif.title")}</p>
        </div>

        <div className="max-h-[420px] overflow-y-auto">
          {list.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {t("notif.empty")}
            </p>
          ) : (
            list.map((item) => (
              <div
                key={item.id}
                className={`flex items-start gap-3 border-b border-border/60 px-3 py-3 transition-colors last:border-0 ${
                  item.read ? "" : "bg-accent/40"
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleClick(item)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left"
                >
                  {item.actor.avatarUrl ? (
                    <img
                      src={item.actor.avatarUrl}
                      alt=""
                      aria-hidden
                      className="size-9 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-foreground"
                    >
                      {initials(item.actor.name) || "V"}
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-3 block text-sm text-foreground">
                      {message(item, t)}
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {relativeTime(item.createdAt, lang)}
                    </span>
                  </span>
                  {!item.read && (
                    <span aria-hidden className="mt-2 size-2 shrink-0 rounded-full bg-link" />
                  )}
                </button>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("notif.options")}
                      className="mt-1 rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                    >
                      <MoreVertical className="size-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() =>
                        toggleRead.mutate({ data: { id: item.id, read: !item.read } })
                      }
                    >
                      {item.read ? t("notif.markUnread") : t("notif.markRead")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onSelect={() => remove.mutate({ data: { id: item.id } })}
                    >
                      {t("notif.remove")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
