import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { History as HistoryIcon } from "lucide-react";
import { Loader2 } from "lucide-react";
import { TopBar } from "@/components/vodsters/TopBar";
import { ResponsiveSideNav } from "@/components/vodsters/SideNav";
import { MobileNavTrigger } from "@/components/vodsters/MobileNavTrigger";
import { EpisodeCard } from "@/components/vodsters/EpisodeCard";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { Button } from "@/components/ui/button";
import { listMyHistory } from "@/lib/views.functions";
import { formatDuration, formatViews, relativeDate } from "@/lib/format";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/lib/i18n";
import type { Episode } from "@/data/podcasts";
import { requireAuthenticatedRoute } from "@/lib/require-authenticated-route";

export const Route = createFileRoute("/history")({
  ssr: false,
  beforeLoad: requireAuthenticatedRoute,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Watch History — Vodsters" },
      {
        name: "description",
        content: "Revisit the videos you have watched most recently on Vodsters.",
      },
      { property: "og:title", content: "Watch History — Vodsters" },
      {
        property: "og:description",
        content: "Your private list of recently watched videos on Vodsters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HistoryPage,
});

function HistoryPage() {
  const [signInOpen, setSignInOpen] = useState(false);
  const [reason, setReason] = useState<"watch" | "upload">("watch");
  const { isAuthenticated, loading } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const fetchHistory = useServerFn(listMyHistory);

  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ["my-history"],
    queryFn: ({ pageParam }) => fetchHistory({ data: { offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    enabled: !loading && isAuthenticated,
    retry: false,
  });

  const episodes: Episode[] = dedupe(data?.pages.flatMap((p) => p.items) ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    channel: row.channel_name ?? "Unknown channel",
    channelHandle: row.channel_handle,
    creatorId: row.user_id,
    verified: true,
    views: formatViews(row.views ?? 0, lang),
    posted: relativeDate(row.created_at, lang),
    duration: formatDuration(row.duration_seconds),
    thumbnail: row.thumbnail_url,
  }));

  const sentinelRef = useInfiniteScroll(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, Boolean(hasNextPage));

  const promptSignIn = (next: "watch" | "upload") => {
    setReason(next);
    setSignInOpen(true);
  };

  const handleUpload = () => {
    if (isAuthenticated) {
      navigate({ to: "/your-videos", search: { upload: "1" } });
      return;
    }
    promptSignIn("upload");
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopBar
        onUpload={handleUpload}
        onSignIn={() => promptSignIn("watch")}
        mobileNav={<MobileNavTrigger />}
      />

      <div className="flex flex-1 items-start">
        <ResponsiveSideNav />

        <main className="min-w-0 flex-1 px-4 pb-12 sm:px-6">
          <div className="mb-4 flex items-center gap-2">
            <h1 className="font-display text-lg font-semibold text-foreground">{t("history.title")}</h1>
          </div>

          {loading || (isAuthenticated && isLoading) ? (
            <p className="text-sm text-muted-foreground">{t("history.loading")}</p>
          ) : !isAuthenticated ? (
            <EmptyPanel
              title={t("history.signInTitle")}
              body={t("history.signInBody")}
              action={
                <Button onClick={() => promptSignIn("watch")}>{t("common.signIn")}</Button>
              }
            />
          ) : episodes.length === 0 ? (
            <EmptyPanel
              title={t("history.emptyTitle")}
              body={t("history.emptyBody")}
            />
          ) : (
            <div className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
              {episodes.map((episode) => (
                <EpisodeCard key={episode.id} episode={episode} />
              ))}
            </div>
          )}
          <div ref={sentinelRef} aria-hidden className="h-px" />
          {isFetchingNextPage ? (
            <div className="flex justify-center py-6">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
            </div>
          ) : null}
        </main>
      </div>

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} reason={reason} />
    </div>
  );
}

function EmptyPanel({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border py-24 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-surface">
        <HistoryIcon className="size-7 text-muted-foreground" />
      </div>
      <div>
        <p className="text-base font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}

function dedupe<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}
