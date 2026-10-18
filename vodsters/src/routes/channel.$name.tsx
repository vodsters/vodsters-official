import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Link as LinkIcon, Loader2, Pencil, UploadCloud } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TopBar } from "@/components/vodsters/TopBar";
import { ResponsiveSideNav } from "@/components/vodsters/SideNav";
import { MobileNavTrigger } from "@/components/vodsters/MobileNavTrigger";
import { EpisodeCard } from "@/components/vodsters/EpisodeCard";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { CustomizeChannelDialog } from "@/components/vodsters/CustomizeChannelDialog";
import { Button } from "@/components/ui/button";
import { listCreatorPodcasts } from "@/lib/podcasts.functions";
import {
  getChannelProfileByHandle,
  updateMyChannelImage,
  type ChannelProfile,
} from "@/lib/channel-profile.functions";
import { getSubscriberCount, getSubscriptionState, toggleSubscription } from "@/lib/subscriptions.functions";
import { formatDuration, formatViews, relativeDate } from "@/lib/format";
import { NameBadges } from "@/components/vodsters/NameBadges";
import { useAuth } from "@/hooks/useAuth";
import { SubscribeButton } from "@/components/vodsters/SubscribeButton";
import { useI18n } from "@/lib/i18n";
import { formatSubscribers } from "@/lib/format";
import type { Episode } from "@/data/podcasts";
import thumbFallback from "@/assets/featured-podcaster.jpg";
import avatarFallback from "@/assets/avatar-1.jpg";
import bannerFallback from "@/assets/channel-banner.jpg";

const profileQueryOptions = (handle: string) =>
  queryOptions({
    queryKey: ["channel-profile", handle],
    queryFn: () => getChannelProfileByHandle({ data: { handle } }),
  });

const creatorPodcastsQueryOptions = (creatorId: string) =>
  queryOptions({
    queryKey: ["creator-podcasts", creatorId],
    queryFn: () => listCreatorPodcasts({ data: { creatorId } }),
  });

export const Route = createFileRoute("/channel/$name")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(profileQueryOptions(params.name)),
  head: ({ params, loaderData }) => {
    const fallback = decodeURIComponent(params.name).replace(/^@+/, "");
    const name = loaderData?.displayName ?? fallback;
    const bio = loaderData?.description?.replace(/\s+/g, " ").trim();
    const description = bio
      ? bio.length > 155
        ? `${bio.slice(0, 154).trimEnd()}…`
        : bio
      : `Watch videos from ${name} on Vodsters.`;
    const title = `${name} — Vodsters`;
    const canonical = `https://vodsters.com/channel/${encodeURIComponent(loaderData?.handle ?? fallback)}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        { property: "og:url", content: canonical },
        { name: "twitter:card", content: "summary_large_image" },
        ...(loaderData ? [] : [{ name: "robots", content: "noindex" }]),
      ],
      links: loaderData ? [{ rel: "canonical", href: canonical }] : [],
    };
  },
  component: ChannelPage,
  errorComponent: ({ error }) => <ChannelError message={error instanceof Error ? error.message : String(error)} />,
  notFoundComponent: () => <ChannelMissing />,
});

function ChannelError({ message }: { message: string }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="p-8 text-sm text-foreground">
      {t("channel.loadFailed")} {message}
    </div>
  );
}

function ChannelMissing() {
  const { t } = useI18n();
  return (
    <div className="grid min-h-screen place-items-center bg-background p-8 text-center">
      <p className="text-sm text-muted-foreground">{t("channel.notExist")}</p>
    </div>
  );
}

function ChannelPage() {
  const { name } = Route.useParams();
  const routeHandle = decodeURIComponent(name);
  const { data: loadedProfile } = useSuspenseQuery(profileQueryOptions(routeHandle));
  const [overrideProfile, setOverrideProfile] = useState<ChannelProfile | null>(null);
  const profile = overrideProfile ?? loadedProfile;

  const [signInOpen, setSignInOpen] = useState(false);
  const [reason, setReason] = useState<"watch" | "upload">("watch");
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const { isAuthenticated, user } = useAuth();
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const creatorId = profile?.userId ?? null;
  const channel = profile?.displayName ?? routeHandle.replace(/^@+/, "");
  const handle = `@${profile?.handle ?? routeHandle.replace(/^@+/, "")}`;
  const description = profile?.description?.trim() ?? "";
  const links = profile?.links ?? [];

  const { data: rows } = useQuery({
    ...creatorPodcastsQueryOptions(creatorId ?? ""),
    enabled: Boolean(creatorId),
  });

  const { data: countData } = useQuery({
    queryKey: ["subscriber-count", creatorId],
    queryFn: () => getSubscriberCount({ data: { creatorId: creatorId! } }),
    enabled: Boolean(creatorId),
  });
  const isOwnChannel = Boolean(user && creatorId && user.id === creatorId);
  const { data: stateData } = useQuery({
    queryKey: ["subscription-state", creatorId],
    queryFn: () => getSubscriptionState({ data: { creatorId: creatorId! } }),
    enabled: Boolean(creatorId) && isAuthenticated && !isOwnChannel,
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

  const avatar =
    profile?.avatarUrl ??
    rows?.find((r) => r.channel_avatar)?.channel_avatar ??
    avatarFallback;
  const banner = profile?.bannerUrl ?? bannerFallback;

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const [uploadingKind, setUploadingKind] = useState<"avatar" | "banner" | null>(null);

  const uploadImage = async (kind: "avatar" | "banner", file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("channel.chooseImage"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("channel.imageTooBig"));
      return;
    }

    setUploadingKind(kind);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `${user.id}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("channel-images")
        .upload(path, file, { upsert: true, contentType: file.type });
      if (error) throw new Error(error.message);

      const next = await updateMyChannelImage({ data: { kind, path } });
      setOverrideProfile(next);
      queryClient.invalidateQueries({ queryKey: ["channel-profile"] });
      queryClient.invalidateQueries({ queryKey: ["podcast-feed"] });
      queryClient.invalidateQueries({ queryKey: ["creator-podcasts"] });
      queryClient.invalidateQueries({ queryKey: ["my-subscriptions"] });
      queryClient.invalidateQueries({ queryKey: ["public-podcast"] });
      toast.success(kind === "avatar" ? t("channel.avatarUpdated") : t("channel.bannerUpdated"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("channel.uploadFailed"));
    } finally {
      setUploadingKind(null);
    }
  };

  const episodes: Episode[] = (rows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    channel,
    channelHandle: row.channel_handle,
    creatorId: creatorId,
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

  const handleSubscribe = () => {
    if (!creatorId) return;
    if (!isAuthenticated) {
      promptSignIn("watch");
      return;
    }
    subscribeMutation.mutate({
      data: {
        creatorId,
        channelName: channel,
        channelAvatar: typeof avatar === "string" ? avatar : null,
      },
    });
  };

  const preview = description.length > 55 ? `${description.slice(0, 55)}… ` : description;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopBar
        onUpload={handleUpload}
        onSignIn={() => promptSignIn("watch")}
        mobileNav={<MobileNavTrigger />}
      />

      <div className="flex flex-1 items-start">
        <ResponsiveSideNav />

        <main className="min-w-0 flex-1 pb-12">
          <div className="relative">
            <img
              src={banner}
              alt={`${channel} banner`}
              width={1920}
              height={256}
              className="h-32 w-full object-cover sm:h-36 md:h-44"
            />

            {isOwnChannel && (
              <>
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void uploadImage("banner", file);
                  }}
                />
                <button
                  type="button"
                  aria-label={t("channel.changeBanner")}
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={uploadingKind !== null}
                  className="absolute right-3 top-3 grid size-9 place-items-center rounded-full bg-background/70 text-foreground backdrop-blur transition-colors hover:bg-background/90 disabled:opacity-60"
                >
                  {uploadingKind === "banner" ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Pencil className="size-4" />
                  )}
                </button>
              </>
            )}

            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2">
              <img
                src={avatar}
                alt={channel}
                width={128}
                height={128}
                className="size-20 rounded-full border-4 border-background object-cover sm:size-28 md:size-32"
              />

              {isOwnChannel && (
                <>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void uploadImage("avatar", file);
                    }}
                  />
                  <button
                    type="button"
                    aria-label={t("channel.changeAvatar")}
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingKind !== null}
                    className="absolute inset-0 grid place-items-center rounded-full bg-background/60 text-foreground opacity-0 transition-opacity hover:opacity-100 focus-visible:opacity-100 disabled:opacity-100"
                  >
                    {uploadingKind === "avatar" ? (
                      <Loader2 className="size-6 animate-spin" />
                    ) : (
                      <Camera className="size-6" />
                    )}
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="px-4 pt-14 sm:px-10 sm:pt-16">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl md:text-5xl">
                    {channel}
                  </h1>
                  <NameBadges userId={creatorId} size={48} />
                  {!isOwnChannel && (
                    <SubscribeButton
                      creatorId={creatorId!}
                      subscribed={subscribed}
                      notify={stateData?.notify ?? "all"}
                      pending={subscribeMutation.isPending || !creatorId}
                      onToggle={handleSubscribe}
                      className="px-5 text-base sm:px-6 sm:text-lg"
                    />
                  )}
                </div>
                <p className="mt-2 text-base text-muted-foreground sm:text-lg">
                  <span className="font-medium">{handle}</span> ·{" "}
                  {formatSubscribers(subscriberCount, lang)}
                </p>
              </div>

              <div className="max-w-lg">
                {isOwnChannel && (
                  <div className="mb-3 flex justify-end">
                    <Button
                      variant="secondary"
                      onClick={() => setCustomizeOpen(true)}
                      className="rounded-full px-3.5 text-sm"
                    >
                      <Pencil className="size-3.5" />
                      {t("channel.customize")}
                    </Button>
                  </div>
                )}

                {description ? (
                  <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
                    {preview}
                    {description.length > 55 && (
                      <button
                        type="button"
                        onClick={() => setDescriptionOpen(true)}
                        className="font-semibold text-foreground hover:underline"
                      >
                        {t("common.more")}
                      </button>
                    )}
                  </p>
                ) : (
                  isOwnChannel && (
                    <p className="text-base text-muted-foreground sm:text-lg">
                      {t("channel.addDescription")}
                    </p>
                  )
                )}

                {links.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-4">
                    {links.map((link, i) => (
                      <a
                        key={`${i}-${link}`}
                        href={link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-sm font-medium text-link hover:underline"
                      >
                        <LinkIcon className="size-4" />
                        {link.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 border-b border-border">
              <span className="inline-block border-b-2 border-foreground px-1 pb-2 text-sm font-semibold text-foreground">
                {t("channel.videos")}
              </span>
            </div>

            {episodes.length === 0 ? (
              <div className="mt-10 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border py-20 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-surface">
                  <UploadCloud className="size-6 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t("channel.emptyVideos")}
                </p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
                {episodes.map((episode) => (
                  <EpisodeCard key={episode.id} episode={episode} />
                ))}
              </div>
            )}
          </div>
        </main>
      </div>

      <CustomizeChannelDialog
        open={customizeOpen}
        onOpenChange={setCustomizeOpen}
        profile={profile}
        onSaved={(next) => {
          setOverrideProfile(next);
          queryClient.invalidateQueries({ queryKey: ["channel-profile"] });
          queryClient.invalidateQueries({ queryKey: ["podcast-feed"] });
          void navigate({ to: "/channel/$name", params: { name: `@${next.handle}` } });
        }}
      />

      <Dialog open={descriptionOpen} onOpenChange={setDescriptionOpen}>
        <DialogContent className="max-w-xl border-border bg-background text-foreground">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-semibold">{t("common.description")}</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <p className="whitespace-pre-wrap text-base leading-relaxed text-foreground">
              {description}
            </p>

            {links.length > 0 && (
              <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4">
                {links.map((link, i) => (
                  <a
                    key={`${i}-${link}`}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 text-sm font-medium text-link hover:underline"
                  >
                    <LinkIcon className="size-4" />
                    {link.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                  </a>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} reason={reason} />
    </div>
  );
}
