import { createFileRoute, notFound, useLocation, useNavigate, useRouter, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { Loader2, MoreVertical, Play, Share2 } from "lucide-react";
import {
  infiniteQueryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import { useInfiniteScroll } from "@/hooks/useInfiniteScroll";
import { StreamPlayer } from "@/components/vodsters/StreamPlayer";
import { TopBar } from "@/components/vodsters/TopBar";
import { ResponsiveSideNav } from "@/components/vodsters/SideNav";
import { MobileNavTrigger } from "@/components/vodsters/MobileNavTrigger";
import { EpisodeCard } from "@/components/vodsters/EpisodeCard";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { CommentSection } from "@/components/vodsters/CommentSection";
import { NameBadges } from "@/components/vodsters/NameBadges";
import { ReportDialog } from "@/components/vodsters/ReportDialog";
import { ShareDialog } from "@/components/vodsters/ShareDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { podcasters, type Episode } from "@/data/podcasts";
import { useAuth } from "@/hooks/useAuth";
import { SubscribeButton } from "@/components/vodsters/SubscribeButton";
import { useI18n } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { getPublicPodcast, listHomeFeed } from "@/lib/podcasts.functions";
import {
  getSubscriberCount,
  getSubscriptionState,
  toggleSubscription,
} from "@/lib/subscriptions.functions";
import { getMyVote, getVoteCounts, setMyVote } from "@/lib/votes.functions";
import { recordView, recordAnonView } from "@/lib/views.functions";
import { getVisitorId } from "@/lib/visitor-id";

import { formatDuration, formatSubscribers, formatViews, relativeDate, streamIframeUrl } from "@/lib/format";
import viewIcon from "@/assets/view-icon.png.asset.json";
import viewIconBlack from "@/assets/view-icon-black.png.asset.json";
import likeIcon from "@/assets/like-icon.png.asset.json";
import likeIconBlack from "@/assets/like-icon-black.png.asset.json";
import dislikeIcon from "@/assets/dislike-icon.png.asset.json";
import dislikeIconBlack from "@/assets/dislike-icon-black.png.asset.json";
import likeIconOn from "@/assets/like-icon-ON.png.asset.json";
import dislikeIconOn from "@/assets/dislike-icon-ON.png.asset.json";
import thumbFallback from "@/assets/thumb-1.jpg";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SITE_URL = "https://vodsters.com";

/**
 * Social crawlers need an absolute URL at least ~1200px wide for the large
 * preview card. Custom covers already have a 1200x630 share copy; Cloudflare's
 * automatic frame defaults to a small width, so ask it for a bigger rendition.
 */
function shareImageUrl(path: string | null): string | null {
  if (!path) return null;
  if (!path.startsWith("http")) return `${SITE_URL}${path}`;
  if (path.includes("cloudflarestream.com") && !path.includes("?")) {
    // Verified: Cloudflare's default frame is 640x360; height must be even.
    return `${path}?width=1200&height=630&fit=crop`;
  }
  return path;
}

function isoDuration(sec: number | null): string | undefined {
  if (!sec || sec <= 0) return undefined;
  const s = Math.round(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${r || (!h && !m) ? `${r}S` : ""}`;
}

type UpNextRaw = {
  id: string;
  title: string;
  channel: string;
  channelHandle: string | null;
  creatorId: string;
  views: number;
  createdAt: string;
  duration: string;
  thumbnail: string;
};

type WatchItem = {
  id: string;
  creatorId: string;
  title: string;
  channel: string;
  channelHandle: string | null;
  verified: boolean;
  views: string;
  posted: string;
  duration: string;
  thumbnail: string | null;
  ogImage: string | null;
  rawViews: number;
  createdAt: string;
  description: string | null;
  avatar: string | null;
  streamUid: string | null;
  subdomain: string | null;
};

type FeedParam = { offset: number; seed?: string };

// Same seeded random order as the home page. `entryKey` is the browser-history
// entry: a new visit draws a new order, Back returns to the cached one.
const upNextQueryOptions = (excludeId: string, entryKey: string, viewer = "anon") =>
  infiniteQueryOptions({
    queryKey: ["up-next", excludeId, entryKey, viewer],
    gcTime: 30 * 60_000,
    staleTime: Infinity,
    queryFn: ({ pageParam }: { pageParam: FeedParam }) =>
      listHomeFeed({ data: { excludeId, offset: pageParam.offset, seed: pageParam.seed } }),
    initialPageParam: { offset: 0 } as FeedParam,
    getNextPageParam: (last): FeedParam | undefined =>
      last.nextOffset === null ? undefined : { offset: last.nextOffset, seed: last.seed },
  });

function entryKeyOf(state: unknown): string {
  return (state as { __TSR_key?: string } | undefined)?.__TSR_key ?? "initial";
}

export const Route = createFileRoute("/watch/$id")({
  loader: async ({ params, context, location }) => {
    if (!UUID_RE.test(params.id)) throw notFound();
    const entryKey = typeof window === "undefined" ? "initial" : entryKeyOf(location.state);
    const [row, feed] = await Promise.all([
      getPublicPodcast({ data: { id: params.id } }),
      context.queryClient.ensureInfiniteQueryData(upNextQueryOptions(params.id, entryKey)),
    ]);
    if (!row) throw notFound();

    return {
      entryKey,
      feed,
      episode: {
        id: row.id,
        creatorId: row.user_id,
        title: row.title,
        channel: row.channel_name ?? "Vodsters creator",
        channelHandle: row.channel_handle,
        verified: true,
        views: formatViews(row.views ?? 0),
        posted: relativeDate(row.created_at),
        duration: formatDuration(row.duration_seconds),
        thumbnail: row.thumbnail_url,
        ogImage: row.og_image_url ?? null,
        rawViews: row.views ?? 0,
        createdAt: row.created_at,
        description: row.description,
        avatar: row.channel_avatar,
        streamUid: row.cloudflare_uid,
        subdomain: row.customer_subdomain,
        indexable: row.status === "ready" && row.visibility === "Public",
        durationSeconds: row.duration_seconds ?? null,
      },
    };
  },
  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [{ title: "Episode unavailable — Vodsters" }, { name: "robots", content: "noindex" }],
      };
    }
    const { episode } = loaderData;
    const title = `${episode.title} — ${episode.channel} | Vodsters`;
    // Collapse line breaks: crawler-facing meta content must stay single-line.
    const own = episode.description?.replace(/\s+/g, " ").trim();
    const description = own
      ? own.length > 155
        ? `${own.slice(0, 154).trimEnd()}…`
        : own
      : `Watch "${episode.title}" from ${episode.channel} on Vodsters. ${episode.views} • ${relativeDate(episode.createdAt)}.`;
    const canonical = `${SITE_URL}/watch/${episode.id}`;
    const image = shareImageUrl(episode.ogImage ?? episode.thumbnail);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "video.other" },
        { property: "og:site_name", content: "Vodsters" },
        { property: "og:url", content: canonical },
        { name: "twitter:card", content: "summary_large_image" },
        ...(episode.indexable ? [] : [{ name: "robots", content: "noindex" }]),
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
      links: [{ rel: "canonical", href: canonical }],
      scripts:
        episode.indexable && episode.streamUid
          ? [
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "VideoObject",
                  name: episode.title,
                  description,
                  thumbnailUrl: image ? [image] : undefined,
                  uploadDate: new Date(episode.createdAt).toISOString(),
                  duration: isoDuration(episode.durationSeconds),
                  embedUrl: streamIframeUrl(episode.subdomain, episode.streamUid),
                  url: canonical,
                  interactionStatistic: {
                    "@type": "InteractionCounter",
                    interactionType: { "@type": "WatchAction" },
                    userInteractionCount: episode.rawViews,
                  },
                }).replace(/</g, "\\u003c"),
              },
            ]
          : [],
    };
  },
  errorComponent: () => <WatchMessage messageKey="watch.notLoaded" />,
  notFoundComponent: () => <WatchMessage messageKey="watch.notExist" />,
  component: WatchPage,
});

function WatchMessage({ messageKey }: { messageKey: "watch.notLoaded" | "watch.notExist" }) {
  const { t } = useI18n();
  return (
    <div className="grid min-h-screen place-items-center bg-background p-8 text-center">
      <p className="text-sm text-muted-foreground">{t(messageKey)}</p>
    </div>
  );
}

const FALLBACK_DESCRIPTION =
  "In this episode we go deep on focus, discipline and the habits that compound over a decade. We cover morning routines, how to protect your attention in a noisy world, and the small decisions that quietly shape a career. Chapters: 00:00 Intro • 08:12 Building attention • 24:40 Habits that stick • 47:05 Q&A • 1:02:18 Closing thoughts.";

function WatchPage() {
  const loaderData = Route.useLoaderData();
  const { episode } = loaderData;
  const entryKey = useLocation({ select: (l) => entryKeyOf(l.state) });
  const viewer = useAuth().user?.id ?? "anon";
  const {
    data: upNextData,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useSuspenseInfiniteQuery({
    ...upNextQueryOptions(episode.id, entryKey, viewer),
    // Server-rendered data is unfiltered (no session), so only signed-out use it.
    ...(viewer === "anon" &&
    (loaderData.entryKey === entryKey || loaderData.entryKey === "initial")
      ? { initialData: loaderData.feed }
      : {}),
  });
  const upNextSeen = new Set<string>();
  const upNextRows = upNextData.pages
    .flatMap((p) => p.items)
    .filter((r) => r.id !== episode.id && (upNextSeen.has(r.id) ? false : (upNextSeen.add(r.id), true)));
  // Desktop: "Up next" shows only as many full rows as fit beside the left column.
  const leftRef = useRef<HTMLElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const [fitCount, setFitCount] = useState<number | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!isDesktop) {
      setFitCount(null);
      return;
    }
    const measure = () => {
      const left = leftRef.current;
      const aside = asideRef.current;
      const grid = gridRef.current;
      if (!left || !aside || !grid) return;
      const card = grid.firstElementChild as HTMLElement | null;
      if (!card) return;
      const style = getComputedStyle(grid);
      const gap = parseFloat(style.rowGap) || 0;
      const cols = style.gridTemplateColumns.split(" ").filter(Boolean).length || 1;
      const rowH = card.offsetHeight + gap;
      if (rowH <= 0) return;
      const headerH = grid.getBoundingClientRect().top - aside.getBoundingClientRect().top;
      const avail = left.getBoundingClientRect().height - headerH;
      const rows = Math.max(1, Math.floor((avail + gap) / rowH));
      setFitCount(rows * cols);
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (leftRef.current) ro.observe(leftRef.current);
    if (gridRef.current) ro.observe(gridRef.current);
    return () => ro.disconnect();
  }, [isDesktop]);
  useEffect(() => {
    if (fitCount !== null && upNextRows.length < fitCount && hasNextPage && !isFetchingNextPage) {
      void fetchNextPage();
    }
  }, [fitCount, upNextRows.length, hasNextPage, isFetchingNextPage, fetchNextPage]);
  const sentinelRef = useInfiniteScroll(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, hasNextPage && !isDesktop);
  const [signInOpen, setSignInOpen] = useState(false);
  const [reason, setReason] = useState<"watch" | "upload">("watch");
  const [playing, setPlaying] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const { t, lang } = useI18n();
  const { whiteMode } = useTheme();
  const navigate = useNavigate();
  const router = useRouter();
  const viewRecorded = useRef(false);
  // Playback (autoplay) can start before the session is known; hold the view until it is.
  const viewPending = useRef(false);
  const queryClient = useQueryClient();


  const creatorId = episode.creatorId;
  const { data: countData } = useQuery({
    queryKey: ["subscriber-count", creatorId],
    queryFn: () => getSubscriberCount({ data: { creatorId } }),
  });
  const isOwnVideo = Boolean(user && user.id === creatorId);
  const { data: stateData } = useQuery({
    queryKey: ["subscription-state", creatorId],
    queryFn: () => getSubscriptionState({ data: { creatorId } }),
    enabled: isAuthenticated && !isOwnVideo,
  });
  const subscribed = Boolean(stateData?.subscribed);
  const subscriberCount = countData?.count ?? 0;

  const subscribeMutation = useMutation({
    mutationFn: toggleSubscription,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscriber-count", creatorId] });
      queryClient.invalidateQueries({ queryKey: ["subscription-state", creatorId] });
      queryClient.invalidateQueries({ queryKey: ["my-subscriptions"] });
    },
  });

  const podcastId = episode.id;
  const { data: voteCounts } = useQuery({
    queryKey: ["vote-counts", podcastId],
    queryFn: () => getVoteCounts({ data: { podcastId } }),
  });
  const { data: myVote } = useQuery({
    queryKey: ["my-vote", podcastId],
    queryFn: () => getMyVote({ data: { podcastId } }),
    enabled: isAuthenticated,
  });
  const vote = isAuthenticated ? (myVote?.value ?? null) : null;
  const likes = voteCounts?.likes ?? 0;
  const dislikes = voteCounts?.dislikes ?? 0;

  const voteMutation = useMutation({
    mutationFn: setMyVote,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["vote-counts", podcastId] });
      queryClient.invalidateQueries({ queryKey: ["my-vote", podcastId] });
    },
  });

  const handleVote = (next: "like" | "dislike") => {
    if (!isAuthenticated) {
      promptSignIn("watch");
      return;
    }
    voteMutation.mutate({ data: { podcastId, value: vote === next ? null : next } });
  };

  const handleSubscribe = () => {
    if (!isAuthenticated) {
      promptSignIn("watch");
      return;
    }
    subscribeMutation.mutate({
      data: { creatorId, channelName: episode.channel, channelAvatar: episode.avatar },
    });
  };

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

  const recordViewOnce = useCallback(() => {
    if (viewRecorded.current) return;
    if (authLoading) {
      // Don't guess signed-out: a signed-in viewer would get a second, anonymous view.
      viewPending.current = true;
      return;
    }
    viewPending.current = false;
    viewRecorded.current = true;

    const record = () => {
      if (isAuthenticated) return recordView({ data: { podcastId } });
      const visitorId = getVisitorId();
      if (!visitorId) return Promise.resolve({ ok: true });
      return recordAnonView({ data: { podcastId, visitorId } });
    };

    void record()
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ["my-history"] });
        return router.invalidate();
      })
      .catch(() => {
        viewRecorded.current = false;
      });
  }, [authLoading, isAuthenticated, podcastId, queryClient, router]);

  // Navigating between videos (e.g. "Up next") changes the id without remounting:
  // reset the guard so the new video can record its own view.
  useEffect(() => {
    viewRecorded.current = false;
    viewPending.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podcastId]);

  // Fire a view that was held back while the session was still loading.
  useEffect(() => {
    if (!authLoading && viewPending.current) recordViewOnce();
  }, [authLoading, recordViewOnce]);

  const handlePlay = () => {
    setPlaying(true);
    recordViewOnce();
  };

  const shareUrl =
    typeof window === "undefined"
      ? `${SITE_URL}/watch/${podcastId}`
      : `${window.location.origin}/watch/${podcastId}`;

  const handleShare = () => {
    const canNativeShare =
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none) and (pointer: coarse)").matches;

    if (canNativeShare) {
      navigator
        .share({ title: episode.title, url: shareUrl })
        .catch((error: unknown) => {
          // User dismissed the sheet: leave them where they are.
          if (error instanceof Error && error.name === "AbortError") return;
          setShareOpen(true);
        });
      return;
    }
    setShareOpen(true);
  };



  const upNext: UpNextRaw[] = upNextRows.map((item) => ({
    id: item.id,
    title: item.title,
    channel: item.channel_name ?? "Unknown channel",
    channelHandle: item.channel_handle,
    creatorId: item.user_id,
    views: item.views ?? 0,
    createdAt: item.created_at,
    duration: formatDuration(item.duration_seconds),
    thumbnail: item.thumbnail_url ?? thumbFallback,
  }));
  const upNextItems: Episode[] = upNext.map((item) => ({
    id: item.id,
    title: item.title,
    channel: item.channel,
    channelHandle: item.channelHandle,
    creatorId: item.creatorId,
    verified: true,
    views: formatViews(item.views, lang),
    posted: relativeDate(item.createdAt, lang),
    duration: item.duration,
    thumbnail: item.thumbnail,
  }));

  const avatar = episode.avatar ?? podcasters[0]!.avatar;
  const description = episode.description?.trim() || FALLBACK_DESCRIPTION;
  const words = description.split(/\s+/);
  const isLong = words.length > 30;
  const preview = words.slice(0, 30).join(" ");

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
          <div className="flex flex-col gap-6 xl:flex-row">
            <section ref={leftRef} className="min-w-0 self-start xl:w-[56%] xl:shrink-0">
              {episode.streamUid ? (
                <StreamPlayer
                  key={podcastId}
                  src={streamIframeUrl(episode.subdomain, episode.streamUid)}
                  title={episode.title}
                  poster={episode.thumbnail}
                  unmuteLabel={t("watch.tapToUnmute")}
                  onPlay={recordViewOnce}
                />
              ) : (
                <button
                  type="button"
                  onClick={handlePlay}
                  aria-label={t("watch.play", { title: episode.title })}
                  className="group relative block w-full overflow-hidden bg-surface"
                >
                  {episode.thumbnail ? (
                    <img
                      src={episode.thumbnail}
                      alt={episode.title}
                      width={1280}
                      height={720}
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div className="aspect-video w-full bg-secondary" />
                  )}
                  <span className="absolute inset-0 bg-black/25 transition-colors group-hover:bg-black/40" />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex size-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-110">
                      <Play className="size-8 translate-x-0.5 fill-current" />
                    </span>
                  </span>
                  <span className="absolute right-3 bottom-3 rounded-[4px] bg-black/80 px-2 py-0.5 text-xs font-medium text-white">
                    {episode.duration}
                  </span>
                </button>
              )}

              <h1 className="mt-4 font-display text-xl leading-snug font-semibold text-foreground">
                {episode.title}
              </h1>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 items-center gap-3">
                  <Link to="/channel/$name" params={{ name: episode.channelHandle ? `@${episode.channelHandle}` : episode.channel }} className="flex min-w-0 items-center gap-3">
                    <img
                      src={avatar}
                      alt={episode.channel}
                      width={40}
                      height={40}
                      className="size-10 shrink-0 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1 text-sm font-semibold text-foreground">
                        <span className="truncate hover:underline">{episode.channel}</span>
                        <span className="shrink-0"><NameBadges userId={creatorId} size={15} /></span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {formatSubscribers(subscriberCount, lang)}
                      </p>
                    </div>
                  </Link>
                  {!isOwnVideo && (
                    <SubscribeButton
                      creatorId={creatorId}
                      subscribed={subscribed}
                      notify={stateData?.notify ?? "all"}
                      pending={subscribeMutation.isPending}
                      onToggle={handleSubscribe}
                      size="sm"
                      className="ml-2 shrink-0"
                    />
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-4">
                  <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <img src={(whiteMode ? viewIconBlack : viewIcon).url} alt="" aria-hidden className="size-5 opacity-90" />
                    {formatViews(episode.rawViews, lang)}
                  </span>
                  <button
                    type="button"
                    aria-label={t("watch.like")}
                    aria-pressed={vote === "like"}
                    onClick={() => handleVote("like")}
                    disabled={voteMutation.isPending}
                    className="flex items-center gap-2 text-sm font-medium text-foreground transition-opacity hover:opacity-70"
                  >
                    <img
                      src={vote === "like" ? likeIconOn.url : (whiteMode ? likeIconBlack : likeIcon).url}
                      alt=""
                      aria-hidden
                      className="size-5"
                    />
                    {likes.toLocaleString()}
                  </button>
                  <button
                    type="button"
                    aria-label={t("watch.dislike")}
                    aria-pressed={vote === "dislike"}
                    onClick={() => handleVote("dislike")}
                    disabled={voteMutation.isPending}
                    className="flex items-center gap-2 text-sm font-medium text-foreground transition-opacity hover:opacity-70"
                  >
                    <img
                      src={vote === "dislike" ? dislikeIconOn.url : (whiteMode ? dislikeIconBlack : dislikeIcon).url}
                      alt=""
                      aria-hidden
                      className="size-5"
                    />
                    {dislikes.toLocaleString()}
                  </button>
                  <button
                    type="button"
                    aria-label={t("watch.share")}
                    onClick={handleShare}
                    className="flex items-center gap-2 text-sm font-medium text-foreground transition-opacity hover:opacity-70"
                  >
                    <Share2 className="size-5" />
                    {t("watch.share")}
                  </button>
                  {!isOwnVideo && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("watch.moreOptions")}
                          className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <MoreVertical className="size-5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            if (!isAuthenticated) {
                              promptSignIn("watch");
                              return;
                            }
                            setReportOpen(true);
                          }}
                        >
                          {t("common.report")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-surface p-4">
                <p className="text-sm font-semibold text-foreground">{relativeDate(episode.createdAt, lang)}</p>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                  {expanded || !isLong ? description : `${preview}… `}
                  {isLong && !expanded && (
                    <button
                      type="button"
                      onClick={() => setExpanded(true)}
                      className="font-semibold text-foreground hover:underline"
                    >
                      {t("common.more")}
                    </button>
                  )}
                </p>
                {isLong && expanded && (
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="mt-2 text-sm font-semibold text-foreground hover:underline"
                  >
                    {t("common.showLess")}
                  </button>
                )}
              </div>

              <CommentSection
                podcastId={podcastId}
                isAuthenticated={isAuthenticated}
                currentUserId={user?.id ?? null}
                onRequireSignIn={() => promptSignIn("watch")}
              />
            </section>


            <aside ref={asideRef} className="min-w-0 flex-1 self-start">
              <h2 className="mb-4 font-display text-base font-semibold text-foreground">
                {t("watch.upNext")}
              </h2>
              {upNextItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t("watch.nothingElse")}</p>
              ) : (
                <div ref={gridRef} className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3">
                  {(fitCount !== null ? upNextItems.slice(0, fitCount) : upNextItems).map((item) => (
                    <EpisodeCard key={item.id} episode={item} />
                  ))}
                </div>
              )}
              <div ref={sentinelRef} aria-hidden className="h-px" />
              {isFetchingNextPage && (
                <div className="flex justify-center py-6">
                  <Loader2 className="size-6 animate-spin text-muted-foreground" />
                </div>
              )}
            </aside>
          </div>
        </main>
      </div>

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} reason={reason} />
      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="video"
        targetId={podcastId}
        podcastId={podcastId}
      />
      <ShareDialog
        open={shareOpen}
        onOpenChange={setShareOpen}
        url={shareUrl}
        title={episode.title}
      />
    </div>
  );
}
