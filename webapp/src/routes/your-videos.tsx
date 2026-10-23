import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Film, Globe, Loader2, Lock, MoreVertical, Pencil, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { EditPodcastDialog, type EditablePodcast } from "@/components/vodsters/EditPodcastDialog";
import { TopBar } from "@/components/vodsters/TopBar";
import { SignInDialog } from "@/components/vodsters/SignInDialog";
import { UploadDialog } from "@/components/vodsters/UploadDialog";
import { useAuth } from "@/hooks/useAuth";
import {
  deleteMyPodcast,
  listMyPodcasts,
  updateMyPodcast,
} from "@/lib/podcasts.functions";
import { formatDate, formatDuration } from "@/lib/format";
import { useI18n, type Translate } from "@/lib/i18n";
import { toast } from "sonner";
import { requireAuthenticatedRoute } from "@/lib/require-authenticated-route";

export const Route = createFileRoute("/your-videos")({
  ssr: false,
  beforeLoad: requireAuthenticatedRoute,
  validateSearch: (search) => {
    const upload = (search as Record<string, unknown>)["upload"];
    return upload === "1" ? { upload: "1" } : {};
  },
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Your videos — Vodsters" },
      {
        name: "description",
        content:
          "Manage the videos you have uploaded to Vodsters: visibility, upload date, views and comments.",
      },
      { property: "og:title", content: "Your videos — Vodsters" },
      {
        property: "og:description",
        content: "Manage your uploaded videos on Vodsters.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: YourPodcastsPage,
});

type PodcastRow = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  r2_original_key: string | null;
  thumbnail_url: string | null;
  duration_seconds: number | null;
  visibility: string;
  status: string;
  views: number;
  comment_count: number;
  created_at: string;
};

function YourPodcastsPage() {
  const { isAuthenticated, loading } = useAuth();
  const { t, lang } = useI18n();
  const [signInOpen, setSignInOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const uploadParam = Route.useSearch({ select: (s) => s.upload });
  const queryClient = useQueryClient();

  const fetchMine = useServerFn(listMyPodcasts);
  const removePodcast = useServerFn(deleteMyPodcast);
  const savePodcast = useServerFn(updateMyPodcast);
  const [editing, setEditing] = useState<EditablePodcast | null>(null);

  const podcastsQuery = useQuery({
    queryKey: ["my-podcasts"],
    queryFn: async () => (await fetchMine()) as unknown as PodcastRow[],
    enabled: isAuthenticated,
  });

  const rows = podcastsQuery.data ?? [];
  // The R2 processor updates podcast rows in the database while jobs run.
  const isPolling = (status: string) => status === "processing" || status === "uploading";
  const hasProcessing = rows.some((row) => isPolling(row.status));

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => removePodcast({ data: { id } }),
    onSuccess: () => {
      toast.success(t("yours.deleted"));
      void queryClient.invalidateQueries({ queryKey: ["my-podcasts"] });
    },
    onError: () => toast.error(t("yours.deleteFailed")),
  });

  const visibilityMutation = useMutation({
    mutationFn: async ({ id, visibility }: { id: string; visibility: "Public" | "Private" }) =>
      savePodcast({ data: { id, visibility } }),
    onSuccess: () => {
      toast.success(t("yours.visibilityUpdated"));
      void queryClient.invalidateQueries({ queryKey: ["my-podcasts"] });
    },
    onError: () => toast.error(t("yours.visibilityFailed")),
  });

  // Refresh while the external R2 transcoder is processing uploads.
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ["my-podcasts"] });
    }, 5000);
    return () => clearInterval(timer);
  }, [hasProcessing, queryClient]);

  useEffect(() => {
    if (uploadParam === "1" && isAuthenticated && !loading) {
      setUploadOpen(true);
    }
  }, [uploadParam, isAuthenticated, loading]);

  const handleUpload = () => {
    if (isAuthenticated) {
      setUploadOpen(true);
      return;
    }
    setSignInOpen(true);
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <TopBar onUpload={handleUpload} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 sm:px-6">
        <h1 className="py-8 font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          {t("yours.title")}
        </h1>

        {loading ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : !isAuthenticated ? (
          <div className="rounded-xl border border-border bg-surface p-8">
            <p className="text-sm text-muted-foreground">
              {t("yours.signInBody")}
            </p>
            <button
              type="button"
              onClick={() => setSignInOpen(true)}
              className="mt-4 rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background"
            >
              {t("common.signIn")}
            </button>
          </div>
        ) : podcastsQuery.isLoading ? (
          <p className="text-sm text-muted-foreground">{t("yours.loading")}</p>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface p-8">
            <p className="text-sm text-muted-foreground">{t("yours.empty")}</p>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="mt-4 rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background"
            >
              {t("yours.uploadFirst")}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-y border-border text-sm text-muted-foreground">
                  <th className="w-12 py-4" />
                  <th className="py-4 font-normal">{t("yours.colVideo")}</th>
                  <th className="w-40 py-4 font-normal">{t("yours.colVisibility")}</th>
                  <th className="w-40 py-4 font-normal">{t("yours.colDate")}</th>
                  <th className="w-28 py-4 font-normal">{t("yours.colViews")}</th>
                  <th className="w-32 py-4 font-normal">{t("yours.colComments")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    t={t}
                    lang={lang}
                    onDelete={() => deleteMutation.mutate(item.id)}
                    onEdit={() =>
                      setEditing({
                        id: item.id,
                        title: item.title,
                        description: item.description,
                        category: item.category,
                        thumbnailUrl: item.thumbnail_url,
                      })
                    }
                    onVisibilityChange={(visibility) =>
                      visibilityMutation.mutate({ id: item.id, visibility })
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <EditPodcastDialog
        podcast={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        onSaved={() => void queryClient.invalidateQueries({ queryKey: ["my-podcasts"] })}
      />

      <SignInDialog open={signInOpen} onOpenChange={setSignInOpen} reason="upload" />
      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={() => {
          for (const queryKey of [
            ["my-podcasts"],
            ["home-feed"],
            ["search-podcasts"],
            ["creator-podcasts"],
            ["subscription-feed"],
            ["up-next"],
          ]) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }}
      />
    </div>
  );
}

function VisibilityIcon({ visibility }: { visibility: string }) {
  if (visibility === "Private") return <Lock className="size-5 text-muted-foreground" />;
  return <Globe className="size-5 text-muted-foreground" />;
}

function Row({
  item,
  t,
  lang,
  onDelete,
  onEdit,
  onVisibilityChange,
}: {
  item: PodcastRow;
  t: Translate;
  lang: "en" | "es";
  onDelete: () => void;
  onEdit: () => void;
  onVisibilityChange: (visibility: "Public" | "Private") => void;
}) {
  const ready = item.status === "ready";
  const canOpen = ready || (
    item.status === "processing" &&
    Boolean(item.r2_original_key) &&
    item.visibility !== "Private"
  );

  return (
    <tr className="border-b border-border">
      <td className="py-5 align-middle">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t("yours.optionsFor", { title: item.title })}
            className="grid size-9 place-items-center rounded-full text-foreground transition-colors hover:bg-accent"
          >
            <MoreVertical className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-40">
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil className="mr-2 size-4" /> {t("common.edit")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onDelete}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="mr-2 size-4" /> {t("common.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
      <td className="py-5">
        <div className="flex items-center gap-4">
          <div className="relative w-[136px] shrink-0 overflow-hidden bg-surface">
            {item.thumbnail_url ? (
              <img
                src={item.thumbnail_url}
                alt={item.title}
                width={272}
                height={153}
                loading="lazy"
                className="aspect-video w-full object-cover"
              />
            ) : (
              <div className="grid aspect-video w-full place-items-center text-muted-foreground">
                <Film className="size-6" />
              </div>
            )}
            {formatDuration(item.duration_seconds) && (
              <span className="absolute right-1.5 bottom-1.5 rounded-[4px] bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
                {formatDuration(item.duration_seconds)}
              </span>
            )}
          </div>
          <div className="min-w-0">
            {canOpen ? (
              <Link
                to="/watch/$id"
                params={{ id: item.id }}
                className="line-clamp-2 max-w-sm text-lg text-foreground hover:underline"
              >
                {item.title}
              </Link>
            ) : (
              <span className="line-clamp-2 max-w-sm text-lg text-foreground">{item.title}</span>
            )}
            {item.status === "error" && (
              <span className="mt-1 block text-xs text-destructive">{t("yours.failed")}</span>
            )}
          </div>
        </div>
      </td>
      <td className="py-5">
        <Select
          value={item.visibility === "Private" ? "Private" : "Public"}
          onValueChange={(value) => onVisibilityChange(value as "Public" | "Private")}
        >
          <SelectTrigger
            aria-label={t("yours.visibilityFor", { title: item.title })}
            className="h-10 w-[140px] border-transparent bg-transparent text-base text-foreground hover:bg-accent"
          >
            <span className="flex items-center gap-2">
              <VisibilityIcon visibility={item.visibility} />
              <span>
                {item.visibility === "Private" ? t("yours.private") : t("yours.public")}
              </span>
            </span>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="Public">{t("yours.public")}</SelectItem>
            <SelectItem value="Private">{t("yours.private")}</SelectItem>
          </SelectContent>
        </Select>
      </td>
      <td className="py-5">
        <div className="text-base font-medium text-foreground">{formatDate(item.created_at, lang)}</div>
        <div className="text-sm text-muted-foreground">{t("yours.uploaded")}</div>
      </td>
      <td className="py-5 text-base font-medium text-foreground">{item.views.toLocaleString(lang === "es" ? "es-ES" : "en-US")}</td>
      <td className="py-5 text-base font-medium text-foreground">
        {item.comment_count.toLocaleString(lang === "es" ? "es-ES" : "en-US")}
      </td>
    </tr>
  );
}
