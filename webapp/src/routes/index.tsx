import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LayoutList, Menu } from "lucide-react";
import { z } from "zod";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { R2Player } from "@/components/vodsters/R2Player";
import { PODCAST_CATEGORIES } from "@/lib/categories";
import { formatDuration, formatViews } from "@/lib/format";
import { getPublicPodcast, listPublicPodcasts, listPublicPodcastsByCategory } from "@/lib/podcasts.functions";

const searchSchema = z.object({ category: z.string().optional() });

export const Route = createFileRoute("/")({
  validateSearch: searchSchema.parse,
  loader: async ({ location }) => {
    const { category } = searchSchema.parse(location.search);
    return category
      ? listPublicPodcastsByCategory({ data: { category } })
      : listPublicPodcasts();
  },
  head: () => ({
    meta: [
      { title: "Vodsters" },
      { name: "description", content: "Browse and watch public videos on Vodsters." },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: MobileFeedPreview,
});

function MobileFeedPreview() {
  const videos = Route.useLoaderData();
  const { category } = Route.useSearch();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const selectedVideo = useQuery({
    queryKey: ["mobile-feed-video", selectedId],
    queryFn: () => getPublicPodcast({ data: { id: selectedId! } }),
    enabled: selectedId !== null,
  });
  const selected = selectedVideo.data;

  return (
    <div className="min-h-screen bg-background pb-[max(env(safe-area-inset-bottom),1rem)] text-foreground">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-3 pt-[env(safe-area-inset-top)] backdrop-blur">
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Open categories"
              className="inline-flex size-10 items-center justify-center rounded-full text-foreground transition-colors hover:bg-surface md:hidden"
            >
              <Menu className="size-6" />
            </button>
          </SheetTrigger>
          <SheetContent
            side="left"
            className="scrollbar-slim w-72 overflow-y-auto bg-sidebar p-3 pt-10 text-sidebar-foreground"
          >
            <SheetTitle className="sr-only">Browse categories</SheetTitle>
            <CategoryNavigation
              category={category}
              onSelect={(next) => {
                setDrawerOpen(false);
                void navigate({ to: "/", search: next ? { category: next } : {} });
              }}
            />
          </SheetContent>
        </Sheet>
        <h1 className="font-display text-xl font-bold tracking-tight">Vodsters</h1>
      </header>

      <div className="flex items-start">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-60 shrink-0 self-start flex-col gap-1 overflow-y-auto bg-sidebar px-3 py-4 text-sidebar-foreground scrollbar-slim md:flex">
          <CategoryNavigation
            category={category}
            onSelect={(next) => void navigate({ to: "/", search: next ? { category: next } : {} })}
          />
        </aside>
        <section
          aria-label="Public videos"
          className="mx-auto grid min-w-0 max-w-6xl flex-1 grid-cols-1 gap-x-4 gap-y-6 p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
        {videos.map((video) => (
          <button
            key={video.id}
            type="button"
            onClick={() => setSelectedId(video.id)}
            className="group min-w-0 text-left"
          >
            <div className="relative aspect-video overflow-hidden rounded-xl bg-surface">
              {video.thumbnail_url ? (
                <img
                  src={video.thumbnail_url}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                />
              ) : (
                <div className="size-full bg-secondary" />
              )}
              {video.duration_seconds ? (
                <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
                  {formatDuration(video.duration_seconds)}
                </span>
              ) : null}
            </div>
            <h2 className="mt-2 line-clamp-2 text-sm font-semibold leading-snug">{video.title}</h2>
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {video.channel_name ?? "Vodsters creator"} · {formatViews(video.views ?? 0)}
            </p>
          </button>
        ))}
        {videos.length === 0 ? (
          <p className="col-span-full py-16 text-center text-sm text-muted-foreground">
            No public videos in this category yet.
          </p>
        ) : null}
        </section>
      </div>

      <Dialog
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        <DialogContent className="w-[calc(100%-1rem)] max-w-4xl border-border bg-black p-0 text-white sm:rounded-xl">
          <DialogTitle className="sr-only">{selected?.title ?? "Video player"}</DialogTitle>
          {selectedVideo.isLoading ? (
            <div className="flex aspect-video items-center justify-center text-sm">Loading video…</div>
          ) : selected && (selected.r2PlaybackUrl || selected.r2OriginalPlaybackUrl) ? (
            <R2Player
              src={selected.r2PlaybackUrl ?? selected.r2OriginalPlaybackUrl!}
              title={selected.title}
              poster={selected.thumbnail_url}
              unmuteLabel="Tap to unmute"
              onPlay={() => undefined}
            />
          ) : (
            <div className="flex aspect-video items-center justify-center px-6 text-center text-sm">
              {selectedVideo.isError
                ? "Could not load this video. Please try again."
                : "This video is not ready to play yet."}
            </div>
          )}
          {selected ? <p className="px-4 py-3 text-sm font-medium">{selected.title}</p> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CategoryNavigation({
  category,
  onSelect,
}: {
  category: string | undefined;
  onSelect: (category: string | undefined) => void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2 px-3 pb-2 pt-1">
        <LayoutList className="size-5 text-muted-foreground" />
        <h2 className="font-display text-base font-semibold">Explore</h2>
      </div>
      <button
        type="button"
        onClick={() => onSelect(undefined)}
        className={`rounded-lg px-3 py-1.5 text-left text-sm transition-colors hover:bg-sidebar-accent ${
          !category ? "bg-sidebar-accent font-semibold text-sidebar-foreground" : "text-muted-foreground"
        }`}
      >
        All videos
      </button>
      {PODCAST_CATEGORIES.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onSelect(item)}
          className={`rounded-lg px-3 py-1.5 text-left text-sm transition-colors hover:bg-sidebar-accent ${
            category === item
              ? "bg-sidebar-accent font-semibold text-sidebar-foreground"
              : "text-muted-foreground"
          }`}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
