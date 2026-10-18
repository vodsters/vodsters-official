import { createFileRoute, useLocation, useNavigate } from "@tanstack/react-router";
import { infiniteQueryOptions, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { useState } from "react";
import { Loader2, UploadCloud } from "lucide-react";
import { z } from "zod";
import { TopBar } from "@/components/vodsters/TopBar";
import { ResponsiveSideNav } from "@/components/vodsters/SideNav";
import { MobileNavTrigger } from "@/components/vodsters/MobileNavTrigger";
import { EpisodeCard } from "@/components/vodsters/EpisodeCard";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { Button } from "@/components/ui/button";
import { listHomeFeed } from "@/lib/podcasts.functions";
import { formatDuration, formatViews, relativeDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { categoryLabel } from "@/lib/categories";
import { useAuth } from "@/hooks/useAuth";
import type { Episode } from "@/data/podcasts";
import thumbFallback from "@/assets/featured-podcaster.jpg";
import homeShareAsset from "@/assets/home-share.jpg.asset.json";

const HOME_SHARE_IMAGE = `https://vodsters.com${homeShareAsset.url}`;

const homeSearchSchema = z.object({
  category: z.string().optional(),
});

type FeedParam = { offset: number; seed?: string };

// The server picks a random seed on the first page; every later page reuses
// it, so the whole feed follows one random order with no repeats or skips.
// `entryKey` is the browser-history entry: each new visit gets a new one (a
// fresh random order), while Back returns to the old entry and its order.
const feedQueryOptions = (category: string | undefined, entryKey: string, viewer = "anon") =>
  infiniteQueryOptions({
    queryKey: ["home-feed", category ?? "all", entryKey, viewer],
    gcTime: 30 * 60_000,
    queryFn: ({ pageParam }: { pageParam: FeedParam }) =>
      listHomeFeed({ data: { category, offset: pageParam.offset, seed: pageParam.seed } }),
    initialPageParam: { offset: 0 } as FeedParam,
    // Never refetch on its own: a refetch would draw a new seed and reshuffle.
    staleTime: Infinity,
    getNextPageParam: (last): FeedParam | undefined =>
      last.nextOffset === null ? undefined : { offset: last.nextOffset, seed: last.seed },
  });

function entryKeyOf(state: unknown): string {
  const key = (state as { __TSR_key?: string } | undefined)?.__TSR_key;
  return key ?? "initial";
}

export const Route = createFileRoute("/")({
  validateSearch: homeSearchSchema.parse,
  loader: async ({ context, location }) => {
    const search = homeSearchSchema.parse(location.search);
    // Returned so the server's first page (and its seed) travels to the
    // browser with the page, keeping server and browser in the same order.
    // The server can't see the browser's history entry, so its page is tagged
    // "initial" and adopted by whichever entry the browser first shows.
    const entryKey = typeof window === "undefined" ? "initial" : entryKeyOf(location.state);
    const feed = await context.queryClient.ensureInfiniteQueryData(
      feedQueryOptions(search.category, entryKey),
    );
    return { entryKey, feed };
  },
  head: () => ({
    meta: [
      { title: "Vodsters" },
      {
        name: "description",
        content:
          "Vodsters is the home for long-form videos. Browse recommended videos and follow your favorite creators.",
      },
      { property: "og:title", content: "Vodsters" },
      {
        property: "og:description",
        content:
          "Browse recommended long-form videos and follow your favorite creators on Vodsters.",
      },
      { property: "og:image", content: HOME_SHARE_IMAGE },
      { name: "twitter:image", content: HOME_SHARE_IMAGE },
    ],
  }),
  component: Home,
  errorComponent: ({ error }) => <HomeError message={error instanceof Error ? error.message : String(error)} />,
});

function HomeError({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="p-8 text-sm text-foreground">
      {t("home.loadFailed")} {message}
    </div>
  );
}

function Home() {
  const [signInOpen, setSignInOpen] = useState(false);

  const [reason, setReason] = useState<"watch" | "upload">("watch");
  const { isAuthenticated, user } = useAuth();
  const viewer = user?.id ?? "anon";
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const category = search.category;
  const entryKey = useLocation({ select: (l) => entryKeyOf(l.state) });
  const loaderData = Route.useLoaderData();
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = useSuspenseInfiniteQuery({
    ...feedQueryOptions(category, entryKey, viewer),
    // Server-rendered data ("initial") seeds the first visit; otherwise only
    // reuse loader data that belongs to this exact history entry. It is
    // unfiltered (no session on the server), so signed-in viewers refetch.
    ...(viewer === "anon" &&
    (loaderData.entryKey === entryKey || loaderData.entryKey === "initial")
      ? { initialData: loaderData.feed }
      : {}),
  });
  const seen = new Set<string>();
  const rows = data.pages
    .flatMap((p) => p.items)
    .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
  const sentinelRef = useInfiniteScroll(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, hasNextPage);

  const episodes: Episode[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    channel: row.channel_name ?? "Unknown channel",
    channelHandle: row.channel_handle,
    creatorId: row.user_id,
    verified: true,
    views: formatViews(row.views ?? 0, lang),
    posted: relativeDate(row.created_at, lang),
    duration: formatDuration(row.duration_seconds),
    thumbnail: row.thumbnail_url ?? thumbFallback,
  }));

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

  const heading = category ? categoryLabel(category, lang) : t("home.recommended");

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
            <h1 className="font-display text-lg font-semibold text-foreground">{heading}</h1>
          </div>


          {episodes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border py-24 text-center">
              <div className="flex size-14 items-center justify-center rounded-full bg-surface">
                <UploadCloud className="size-7 text-muted-foreground" />
              </div>
              <div>
                {category ? (
                  <>
                    <p className="text-base font-semibold text-foreground">
                      {t("home.emptyCategoryTitle")}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {t("home.emptyCategoryBody", { category: categoryLabel(category, lang) })}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-base font-semibold text-foreground">
                      {t("home.emptyTitle")}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">{t("home.emptyBody")}</p>
                  </>
                )}
              </div>
              <Button onClick={handleUpload}>{t("home.uploadCta")}</Button>
            </div>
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
