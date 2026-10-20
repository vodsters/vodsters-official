import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { useState } from "react";
import { Loader2, SearchX } from "lucide-react";
import { z } from "zod";
import { TopBar } from "@/components/vodsters/TopBar";
import { NameBadges } from "@/components/vodsters/NameBadges";
import { ResponsiveSideNav } from "@/components/vodsters/SideNav";
import { MobileNavTrigger } from "@/components/vodsters/MobileNavTrigger";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { searchChannels, searchPodcasts } from "@/lib/search.functions";
import { formatDuration, formatSubscribers, formatViews, relativeDate } from "@/lib/format";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/lib/i18n";

const searchSchema = z.object({
  q: z.string().optional(),
});

const podcastResultsOptions = (q: string) =>
  infiniteQueryOptions({
    queryKey: ["search-podcasts", q],
    queryFn: ({ pageParam }: { pageParam: number }) =>
      searchPodcasts({ data: { q, offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last, _all, lastParam) => (last.length === 24 ? lastParam + 24 : undefined),
  });

const channelResultsOptions = (q: string) =>
  queryOptions({
    queryKey: ["search-channels", q],
    queryFn: () => searchChannels({ data: { q } }),
  });

export const Route = createFileRoute("/search")({
  validateSearch: searchSchema.parse,
  loaderDeps: ({ search }) => ({ q: search.q?.trim() ?? "" }),
  loader: ({ context, deps }) => {
    if (!deps.q) return;
    context.queryClient.ensureInfiniteQueryData(podcastResultsOptions(deps.q));
    context.queryClient.prefetchQuery(channelResultsOptions(deps.q));
  },
  head: () => ({
    meta: [
      { title: "Search — Vodsters" },
      { name: "description", content: "Search videos and creators on Vodsters." },
      { property: "og:title", content: "Search — Vodsters" },
      { property: "og:description", content: "Search videos and creators on Vodsters." },
    ],
  }),
  component: SearchPage,
  errorComponent: ({ error }) => <SearchError message={error instanceof Error ? error.message : String(error)} />,
});

function SearchError({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="p-8 text-sm text-foreground">
      {t("search.failed")} {message}
    </div>
  );
}

function SearchPage() {
  const [signInOpen, setSignInOpen] = useState(false);
  const [reason, setReason] = useState<"watch" | "upload">("watch");
  const { isAuthenticated } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { q } = Route.useSearch();
  const query = q?.trim() ?? "";

  const {
    data: podcastPages,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    ...podcastResultsOptions(query),
    enabled: query.length > 0,
  });
  const seen = new Set<string>();
  const podcasts = (podcastPages?.pages.flat() ?? []).filter((r) =>
    seen.has(r.id) ? false : (seen.add(r.id), true),
  );
  const sentinelRef = useInfiniteScroll(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, Boolean(hasNextPage));
  const { data: channels = [] } = useQuery({
    ...channelResultsOptions(query),
    enabled: query.length > 0,
  });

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

  const hasResults = query.length > 0 && (podcasts.length > 0 || channels.length > 0);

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
          <h1 className="mb-5 font-display text-lg font-semibold text-foreground">
            {query ? (
              <>
                {t("search.resultsFor")}{" "}
                <span className="text-muted-foreground">“{query}”</span>
              </>
            ) : (
              t("search.title")
            )}
          </h1>

          {!query ? (
            <EmptyState
              title={t("search.typeTitle")}
              body={t("search.typeBody")}
            />
          ) : !hasResults ? (
            <EmptyState
              title={t("search.noResultsTitle")}
              body={t("search.noResultsBody", { query })}
            />
          ) : (
            <div className="flex max-w-5xl flex-col gap-4">
              {channels.map((channel) => (
                <Link
                  key={channel.userId}
                  to="/channel/$name"
                  params={{ name: `@${channel.handle}` }}
                  className="flex items-center gap-4 rounded-xl p-1.5 transition-colors hover:bg-surface"
                >
                  {channel.avatarUrl ? (
                    <img
                      src={channel.avatarUrl}
                      alt={channel.displayName}
                      width={64}
                      height={64}
                      className="size-14 shrink-0 rounded-full object-cover sm:size-16"
                    />
                  ) : (
                    <div className="grid size-14 shrink-0 place-items-center rounded-full bg-secondary text-xl font-semibold text-secondary-foreground sm:size-16">
                      {channel.displayName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 truncate text-base font-semibold text-foreground">
                      {channel.displayName}
                      <NameBadges userId={channel.userId} size={15} />
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      @{channel.handle} · {formatSubscribers(channel.subscribers, lang)}
                    </p>
                  </div>
                </Link>
              ))}

              {podcasts.map((podcast) => (
                <div key={podcast.id} className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    to="/watch/$id"
                    params={{ id: podcast.id }}
                    className="group relative block w-full shrink-0 overflow-hidden sm:w-[210px] lg:w-[280px]"
                  >
                    {podcast.thumbnail_url ? (
                      <img
                        src={podcast.thumbnail_url}
                        alt={podcast.title}
                        loading="lazy"
                        className="aspect-video w-full object-cover transition-transform group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div className="aspect-video w-full bg-secondary" />
                    )}
                    {formatDuration(podcast.duration_seconds) && (
                      <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1 py-0.5 text-[10px] font-medium text-white">
                        {formatDuration(podcast.duration_seconds)}
                      </span>
                    )}
                  </Link>

                  <div className="min-w-0 flex-1">
                    <Link
                      to="/watch/$id"
                      params={{ id: podcast.id }}
                      className="line-clamp-2 text-base font-semibold leading-snug text-foreground hover:text-primary"
                    >
                      {podcast.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {formatViews(podcast.views ?? 0, lang)} · {relativeDate(podcast.created_at, lang)}
                    </p>

                    <Link
                      to="/channel/$name"
                      params={{ name: podcast.channel_handle ? `@${podcast.channel_handle}` : podcast.channel_name ?? "unknown" }}
                      className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      {podcast.channel_avatar ? (
                        <img
                          src={podcast.channel_avatar}
                          alt={podcast.channel_name ?? "Channel"}
                          width={22}
                          height={22}
                          referrerPolicy="no-referrer"
                          className="size-5.5 rounded-full object-cover"
                        />
                      ) : (
                        <span className="grid size-5.5 place-items-center rounded-full bg-secondary text-[10px] font-semibold text-secondary-foreground">
                          {(podcast.channel_name ?? "?").charAt(0).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate">{podcast.channel_name ?? "Unknown channel"}</span>
                    </Link>

                    {podcast.description ? (
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                        {podcast.description}
                      </p>
                    ) : null}
                  </div>
                </div>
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

function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border py-24 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-surface">
        <SearchX className="size-7 text-muted-foreground" />
      </div>
      <div>
        <p className="text-base font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
