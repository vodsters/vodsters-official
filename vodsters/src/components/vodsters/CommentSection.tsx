import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreVertical } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  addComment,
  deleteComment,
  listPodcastComments,
  updateComment,
  type CommentNode,
} from "@/lib/comments.functions";
import { NameBadges } from "@/components/vodsters/NameBadges";
import { ReportDialog } from "@/components/vodsters/ReportDialog";
import { relativeTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

type Props = {
  podcastId: string;
  isAuthenticated: boolean;
  currentUserId: string | null;
  onRequireSignIn: () => void;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function Avatar({ node, size }: { node: CommentNode; size: "sm" | "md" }) {
  const cls = size === "md" ? "size-9" : "size-7";
  if (node.author.avatarUrl) {
    return (
      <img
        src={node.author.avatarUrl}
        alt=""
        aria-hidden
        className={`${cls} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${cls} grid shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-semibold text-foreground`}
    >
      {initials(node.author.name) || "V"}
    </span>
  );
}

function CommentComposer({
  placeholder,
  submitLabel,
  pending,
  autoFocus,
  onCancel,
  onSubmit,
  initialValue = "",
}: {
  placeholder: string;
  submitLabel: string;
  pending: boolean;
  autoFocus?: boolean;
  onCancel?: () => void;
  onSubmit: (value: string) => void;
  initialValue?: string;
}) {
  const [value, setValue] = useState(initialValue);
  const trimmed = value.trim();
  const { t } = useI18n();

  return (
    <div className="min-w-0 flex-1">
      <Textarea
        value={value}
        autoFocus={autoFocus}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        maxLength={2000}
        rows={2}
        className="min-h-[44px] resize-none border-0 border-b border-border bg-transparent px-0 focus-visible:ring-0"
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            {t("common.cancel")}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          disabled={!trimmed || pending}
          onClick={() => {
            onSubmit(trimmed);
            setValue("");
          }}
        >
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

function CommentBody({ body }: { body: string }) {
  const parts = body.split(/(@[A-Za-z0-9_.-]+)/g);
  return (
    <p className="mt-1 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
      {parts.map((part, index) =>
        part.startsWith("@") && part.length > 1 ? (
          <Link
            key={index}
            to="/channel/$name"
            params={{ name: part }}
            className="font-medium text-link hover:underline"
          >
            {part}
          </Link>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </p>
  );
}

type ReplyTarget = { rootId: string; nodeId: string; prefill: string };

export function CommentSection({
  podcastId,
  isAuthenticated,
  currentUserId,
  onRequireSignIn,
}: Props) {
  const queryClient = useQueryClient();
  const { t, lang } = useI18n();
  const listFn = useServerFn(listPodcastComments);
  const addFn = useServerFn(addComment);
  const updateFn = useServerFn(updateComment);
  const deleteFn = useServerFn(deleteComment);

  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [reportTarget, setReportTarget] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["comments", podcastId],
    queryFn: () => listFn({ data: { podcastId } }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["comments", podcastId] });
  };

  const createMutation = useMutation({
    mutationFn: addFn,
    onSuccess: () => {
      setReplyTo(null);
      invalidate();
    },
  });
  const editMutation = useMutation({
    mutationFn: updateFn,
    onSuccess: () => {
      setEditing(null);
      invalidate();
    },
  });
  const removeMutation = useMutation({ mutationFn: deleteFn, onSuccess: invalidate });

  const comments = data?.comments ?? [];
  const total = data?.total ?? 0;

  const [highlighted, setHighlighted] = useState<string | null>(null);

  useEffect(() => {
    if (comments.length === 0) return;
    const hash = window.location.hash.replace(/^#/, "");
    if (!hash.startsWith("comment-")) return;
    const targetId = hash.slice("comment-".length);

    let rootId: string | null = null;
    for (const top of comments) {
      if (top.id === targetId) rootId = top.id;
      else if (top.replies.some((reply) => reply.id === targetId)) rootId = top.id;
      if (rootId) break;
    }
    if (!rootId) return;

    if (rootId !== targetId) setExpanded((prev) => ({ ...prev, [rootId as string]: true }));
    setHighlighted(targetId);

    const timer = window.setTimeout(() => {
      document
        .getElementById(`comment-${targetId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    const clear = window.setTimeout(() => setHighlighted(null), 4000);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(clear);
    };
  }, [comments]);

  const requireAuth = () => {
    if (isAuthenticated) return true;
    onRequireSignIn();
    return false;
  };


  const handleDelete = (node: CommentNode) => {
    const message =
      node.replies.length > 0
        ? node.replies.length === 1
          ? t("comments.confirmDeleteReply")
          : t("comments.confirmDeleteReplies", { count: node.replies.length })
        : t("comments.confirmDelete");
    if (!window.confirm(message)) return;
    removeMutation.mutate({ data: { id: node.id } });
  };

  const renderNode = (node: CommentNode, isReply: boolean, rootId?: string) => {
    const threadRootId = rootId ?? node.id;
    const mention = node.author.handle ? `@${node.author.handle}` : `@${node.author.name}`;
    const isOwn = Boolean(currentUserId && currentUserId === node.author.userId);
    const channelParam = node.author.handle ? `@${node.author.handle}` : node.author.name;
    const isEditing = editing === node.id;
    const replyCount = node.replies.length;
    const isOpen = Boolean(expanded[node.id]);

    return (
      <div
        key={node.id}
        id={`comment-${node.id}`}
        className={`flex gap-3 rounded-xl transition-colors ${
          highlighted === node.id ? "bg-accent/50 p-2 ring-1 ring-link" : ""
        }`}
      >

        <Link
          to="/channel/$name"
          params={{ name: channelParam }}
          aria-label={node.author.name}
          className="shrink-0"
        >
          <Avatar node={node} size={isReply ? "sm" : "md"} />
        </Link>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <Link
                to="/channel/$name"
                params={{ name: channelParam }}
                className="font-semibold text-foreground hover:underline"
              >
                {node.author.name}
              </Link>
              <NameBadges userId={node.author.userId} size={13} className="-ml-1" />
              {node.author.handle && (
                <span className="text-xs text-muted-foreground">@{node.author.handle}</span>
              )}
              <span className="text-xs text-muted-foreground">
                {relativeTime(node.createdAt, lang)}
                {node.edited ? t("comments.edited") : ""}
              </span>
            </div>

            {!isEditing && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t("comments.options")}
                    className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <MoreVertical className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {isOwn ? (
                    <>
                      <DropdownMenuItem onSelect={() => setEditing(node.id)}>
                        {t("common.edit")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => handleDelete(node)}
                      >
                        {t("common.delete")}
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem
                      onSelect={() => {
                        if (!requireAuth()) return;
                        setReportTarget(node.id);
                      }}
                    >
                      {t("common.report")}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {isEditing ? (
            <div className="mt-2 flex">
              <CommentComposer
                placeholder={t("comments.editPlaceholder")}
                submitLabel={t("common.save")}
                initialValue={node.body}
                pending={editMutation.isPending}
                autoFocus
                onCancel={() => setEditing(null)}
                onSubmit={(value) => editMutation.mutate({ data: { id: node.id, body: value } })}
              />
            </div>
          ) : (
            <CommentBody body={node.body} />
          )}

          {!isEditing && (
            <div className="mt-2 flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  if (!requireAuth()) return;
                  setReplyTo(
                    replyTo?.nodeId === node.id
                      ? null
                      : {
                          rootId: threadRootId,
                          nodeId: node.id,
                          prefill: isReply ? `${mention} ` : "",
                        },
                  );
                  if (isReply) return;
                  setExpanded((prev) => ({ ...prev, [node.id]: true }));
                }}
                className="text-xs font-semibold text-muted-foreground hover:text-foreground"
              >
                {t("common.reply")}
              </button>
              {!isReply && replyCount > 0 && (
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => ({ ...prev, [node.id]: !isOpen }))}
                  className="text-xs font-semibold text-link hover:underline"
                >
                  {isOpen
                    ? replyCount === 1
                      ? t("comments.hideReply")
                      : t("comments.hideReplies", { count: replyCount })
                    : replyCount === 1
                      ? t("comments.viewReply")
                      : t("comments.viewReplies", { count: replyCount })}
                </button>
              )}
            </div>
          )}

          {replyTo?.nodeId === node.id && (
            <div className="mt-3 flex gap-3">
              <CommentComposer
                key={`reply-${node.id}`}
                placeholder={t("comments.replyPlaceholder")}
                submitLabel={t("common.reply")}
                initialValue={replyTo.prefill}
                autoFocus
                pending={createMutation.isPending}
                onCancel={() => setReplyTo(null)}
                onSubmit={(value) =>
                  createMutation.mutate({
                    data: { podcastId, parentId: replyTo.rootId, body: value },
                  })
                }
              />
            </div>
          )}

          {!isReply && replyCount > 0 && isOpen && (
            <div className="mt-4 space-y-4 border-l border-border pl-4">
              {node.replies.map((reply) => renderNode(reply, true, threadRootId))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="mt-6">
      <h2 className="font-display text-base font-semibold text-foreground">
        {total} {total === 1 ? t("comments.one") : t("comments.many")}
      </h2>

      <div className="mt-4 flex gap-3">
        {isAuthenticated ? (
          <CommentComposer
            placeholder={t("comments.addPlaceholder")}
            submitLabel={t("comments.submit")}
            pending={createMutation.isPending}
            onSubmit={(value) =>
              createMutation.mutate({ data: { podcastId, parentId: null, body: value } })
            }
          />
        ) : (
          <button
            type="button"
            onClick={onRequireSignIn}
            className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-foreground/30"
          >
            {t("comments.signInPrompt")}
          </button>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {comments.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t("comments.empty")}
          </p>
        ) : (
          comments.map((node) => renderNode(node, false))
        )}
      </div>

      {reportTarget && (
        <ReportDialog
          open
          onOpenChange={(open) => !open && setReportTarget(null)}
          targetType="comment"
          targetId={reportTarget}
          podcastId={podcastId}
        />
      )}
    </section>
  );
}
