import { useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Ban, Check, Loader2, RotateCcw, Search, ShieldAlert, Trash2, UserX } from "lucide-react";

import { TopBar } from "@/components/vodsters/TopBar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { KYC_ENABLED } from "@/lib/kyc-config";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  adminBanUser,
  adminDeleteComment,
  adminDeleteVideo,
  adminListComments,
  adminListUsers,
  adminListVideos,
  adminTotalViews,
  checkAdminAccess,
} from "@/lib/admin.functions";
import { adminRetention } from "@/lib/retention.functions";
import {
  adminListReports,
  adminResolveReports,
  REPORT_REASONS,
  type AdminReportGroup,
} from "@/lib/reports.functions";
import {
  adminListBadgeUsers,
  adminToggleBadge,
  type BadgeKind,
} from "@/lib/badges.functions";
import {
  adminApproveVerification,
  adminIdentityBan,
  adminLiftBan,
  adminListVerifications,
  adminRemoveExemption,
  adminResetVerification,
  adminVerificationFunnel,
  type AdminVerificationRow,
  type VerificationFunnel,
} from "@/lib/verification.admin.functions";
import { BadgeIcons } from "@/components/vodsters/NameBadges";
import { formatDate, formatDuration } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin")({
  component: AdminPage,
  head: () => ({
    meta: [
      { name: "robots", content: "noindex" },
      { title: "Admin — Vodsters" },
      { name: "description", content: "Vodsters moderation dashboard for owners and admins." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Admin — Vodsters" },
      { property: "og:description", content: "Vodsters moderation dashboard." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type Confirm = { title: string; description: string; action: () => void } | null;

function AdminPage() {
  const navigate = useNavigate();
  const checkAccess = useServerFn(checkAdminAccess);

  const access = useQuery({
    queryKey: ["admin", "access"],
    queryFn: () => checkAccess({ data: undefined as never }),
    retry: false,
  });

  if (access.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-muted-foreground">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Checking access…
      </div>
    );
  }

  if (!access.data?.admin) {
    void navigate({ to: "/", replace: true });
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 bg-background text-muted-foreground">
        <ShieldAlert className="h-4 w-4" /> Not authorized.
      </div>
    );
  }

  return <AdminDashboard />;
}

function RetentionSection() {
  const fetchRetention = useServerFn(adminRetention);
  const q = useQuery({
    queryKey: ["admin", "retention"],
    queryFn: () => fetchRetention({ data: undefined as never }),
  });
  if (!q.data) return q.error ? <p className="text-sm text-destructive">{String(q.error)}</p> : <Loading />;
  const { weeks, cohorts } = q.data;
  const maxCols = Math.max(0, ...cohorts.map((c) => c.cells.length));
  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        Logged-in users only; owner and test accounts excluded. Weeks start Monday. Weeks marked
        "est." are rebuilt from views, comments, uploads, subscriptions and votes (logins not
        recorded before tracking began).
      </p>
      <section>
        <h2 className="mb-2 text-lg font-semibold">Weekly active users</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr><th className="p-2">Week of</th><th className="p-2">Active users</th></tr>
            </thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week} className="border-t">
                  <td className="p-2">
                    {w.week}
                    {w.partial ? " (in progress)" : ""}
                    {w.estimated ? " · est." : ""}
                  </td>
                  <td className="p-2 tabular-nums">{w.active}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">Signup cohorts (% active in each month after signup)</h2>
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="p-2">Month</th>
                <th className="p-2">Users</th>
                {Array.from({ length: maxCols }, (_, i) => (
                  <th key={i} className="p-2 whitespace-nowrap">Month {i}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cohorts.map((c) => (
                <tr key={c.month} className="border-t">
                  <td className="p-2">{c.month}</td>
                  <td className="p-2 tabular-nums">{c.size}</td>
                  {Array.from({ length: maxCols }, (_, i) => {
                    const cell = c.cells[i];
                    return (
                      <td
                        key={i}
                        className={`p-2 tabular-nums whitespace-nowrap ${cell?.partial ? "text-muted-foreground" : ""}`}
                      >
                        {cell ? `${cell.pct}%${cell.partial ? " (in progress)" : ""}` : ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Active = a signed-in user who watched, commented, uploaded, subscribed, liked/disliked,
          or visited the site while signed in. Owner/test accounts are excluded.
        </p>
      </section>
    </div>
  );
}

function AdminDashboard() {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const navigate = useNavigate();

  const listUsers = useServerFn(adminListUsers);
  const listVideos = useServerFn(adminListVideos);
  const totalViews = useServerFn(adminTotalViews);
  const listComments = useServerFn(adminListComments);
  const listReports = useServerFn(adminListReports);
  const listBadgeUsers = useServerFn(adminListBadgeUsers);
  const listVerifications = useServerFn(adminListVerifications);

  const usersQuery = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => listUsers({ data: undefined as never }),
  });
  const videosQuery = useQuery({
    queryKey: ["admin", "videos"],
    queryFn: () => listVideos({ data: undefined as never }),
  });
  const viewsQuery = useQuery({
    queryKey: ["admin", "total-views"],
    queryFn: () => totalViews({ data: undefined as never }),
  });
  const commentsQuery = useQuery({
    queryKey: ["admin", "comments"],
    queryFn: () => listComments({ data: undefined as never }),
  });
  const reportsQuery = useQuery({
    queryKey: ["admin", "reports", false],
    queryFn: () => listReports({ data: { includeResolved: false } }),
  });
  const badgeUsersQuery = useQuery({
    queryKey: ["admin", "badge-users"],
    queryFn: () => listBadgeUsers({ data: undefined as never }),
  });
  const verificationsQuery = useQuery({
    queryKey: ["admin", "verifications"],
    queryFn: () => listVerifications({ data: undefined as never }),
    enabled: KYC_ENABLED,
  });

  const count = (n: number | undefined) => (typeof n === "number" ? ` (${n})` : "");
  const creatorCount = (usersQuery.data ?? []).filter((u) => u.uploads > 0).length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar onUpload={() => void navigate({ to: "/your-videos", search: { upload: "1" } })} />
      <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">
        <h1 className="text-2xl font-semibold">Admin dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Moderate accounts, videos and comments. Destructive actions are permanent.
        </p>

        <Tabs defaultValue="users" className="mt-6">
          <TabsList className="flex-wrap">
            <TabsTrigger value="users">Users{count(usersQuery.data?.length)}</TabsTrigger>
            <TabsTrigger value="creators">
              Creators{usersQuery.data ? ` (${creatorCount})` : ""}
            </TabsTrigger>
            <TabsTrigger value="videos">Videos{count(videosQuery.data?.length)}</TabsTrigger>
            <TabsTrigger value="comments">Comments{count(commentsQuery.data?.length)}</TabsTrigger>
            <TabsTrigger value="reports">Reports{count(reportsQuery.data?.length)}</TabsTrigger>
            <TabsTrigger value="badges">Badges{count(badgeUsersQuery.data?.length)}</TabsTrigger>
            {KYC_ENABLED && (
              <TabsTrigger value="verification">
                Verification{count(verificationsQuery.data?.length)}
              </TabsTrigger>
            )}
            <TabsTrigger value="views">Views</TabsTrigger>
            <TabsTrigger value="retention">Retention</TabsTrigger>
          </TabsList>
          <TabsContent value="users" className="mt-4">
            <UsersSection onConfirm={setConfirm} />
          </TabsContent>
          <TabsContent value="creators" className="mt-4">
            <UsersSection onConfirm={setConfirm} creatorsOnly />
          </TabsContent>
          <TabsContent value="videos" className="mt-4">
            <VideosSection onConfirm={setConfirm} />
          </TabsContent>
          <TabsContent value="comments" className="mt-4">
            <CommentsSection onConfirm={setConfirm} />
          </TabsContent>
          <TabsContent value="reports" className="mt-4">
            <ReportsSection onConfirm={setConfirm} />
          </TabsContent>
          <TabsContent value="badges" className="mt-4">
            <BadgesSection />
          </TabsContent>
          {KYC_ENABLED && (
            <TabsContent value="verification" className="mt-4">
              <VerificationSection onConfirm={setConfirm} />
            </TabsContent>
          )}
          <TabsContent value="views" className="mt-4">
            <div className="flex min-h-64 items-center justify-center rounded-lg border bg-card">
              {typeof viewsQuery.data === "number" ? (
                <div className="text-center">
                  <div className="text-6xl font-bold tabular-nums">
                    {viewsQuery.data.toLocaleString()}
                  </div>
                  <div className="mt-2 text-sm text-muted-foreground">
                    Total views across all videos
                  </div>
                </div>
              ) : (
                <Loading />
              )}
            </div>
          </TabsContent>
          <TabsContent value="retention" className="mt-4">
            <RetentionSection />
          </TabsContent>
        </Tabs>

      </main>

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                confirm?.action();
                setConfirm(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative mb-3 max-w-sm">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="pl-9"
      />
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading…
    </div>
  );
}

function UsersSection({
  onConfirm,
  creatorsOnly = false,
}: {
  onConfirm: (confirm: Confirm) => void;
  creatorsOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListUsers);
  const ban = useServerFn(adminBanUser);

  const users = useQuery({
    queryKey: ["admin", "users"],
    queryFn: () => list({ data: undefined as never }),
  });

  const banMutation = useMutation({
    mutationFn: (input: { userId: string; email: string }) => ban({ data: input }),
    onSuccess: () => {
      toast.success("User banned and content removed");
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    let all = users.data ?? [];
    if (creatorsOnly) all = all.filter((u) => u.uploads > 0);
    return q ? all.filter((u) => u.email.toLowerCase().includes(q)) : all;
  }, [users.data, query, creatorsOnly]);


  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search by email…" />
      {users.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead>Uploads</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((user) => (
              <TableRow key={user.id}>
                <TableCell className="font-medium">
                  {user.email}
                  {user.isAdmin ? (
                    <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                      admin
                    </span>
                  ) : null}
                  {user.banned ? (
                    <span className="ml-2 rounded bg-destructive/20 px-1.5 py-0.5 text-xs text-destructive">
                      banned
                    </span>
                  ) : null}
                </TableCell>
                <TableCell>{formatDate(user.createdAt)}</TableCell>
                <TableCell>{user.uploads}</TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={user.isAdmin || banMutation.isPending}
                    onClick={() =>
                      onConfirm({
                        title: `Ban & remove ${user.email}?`,
                        description:
                          "This blocks the account from logging in and uploading, and permanently deletes all of their videos (database and Cloudflare Stream) and comments. This cannot be undone.",
                        action: () => banMutation.mutate({ userId: user.id, email: user.email }),
                      })
                    }
                  >
                    <UserX className="mr-1 h-4 w-4" /> Ban &amp; Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  {creatorsOnly ? "No creators found." : "No users found."}

                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function VideosSection({ onConfirm }: { onConfirm: (confirm: Confirm) => void }) {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListVideos);
  const remove = useServerFn(adminDeleteVideo);

  const videos = useQuery({
    queryKey: ["admin", "videos"],
    queryFn: () => list({ data: undefined as never }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Video deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = videos.data ?? [];
    return q
      ? all.filter(
          (v) =>
            v.title.toLowerCase().includes(q) ||
            v.uploaderEmail.toLowerCase().includes(q) ||
            (v.channelName ?? "").toLowerCase().includes(q),
        )
      : all;
  }, [videos.data, query]);

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search title or uploader…" />
      {videos.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Title</TableHead>
              <TableHead>Uploader</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((video) => (
              <TableRow key={video.id}>
                <TableCell className="max-w-xs truncate font-medium">
                  <Link to="/watch/$id" params={{ id: video.id }} className="hover:underline">
                    {video.title}
                  </Link>
                </TableCell>
                <TableCell>
                  <span className="block">{video.channelName ?? "—"}</span>
                  <span className="text-xs text-muted-foreground">{video.uploaderEmail}</span>
                </TableCell>
                <TableCell>{formatDate(video.createdAt)}</TableCell>
                <TableCell>{formatDuration(video.durationSeconds)}</TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      onConfirm({
                        title: `Delete “${video.title}”?`,
                        description:
                          "This permanently removes the video from the database and Cloudflare Stream. This cannot be undone.",
                        action: () => deleteMutation.mutate(video.id),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No videos found.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function CommentsSection({ onConfirm }: { onConfirm: (confirm: Confirm) => void }) {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListComments);
  const remove = useServerFn(adminDeleteComment);

  const comments = useQuery({
    queryKey: ["admin", "comments"],
    queryFn: () => list({ data: undefined as never }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: () => {
      toast.success("Comment deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = comments.data ?? [];
    return q
      ? all.filter(
          (c) =>
            c.body.toLowerCase().includes(q) ||
            c.authorEmail.toLowerCase().includes(q) ||
            c.podcastTitle.toLowerCase().includes(q),
        )
      : all;
  }, [comments.data, query]);

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search comment, author or video…" />
      {comments.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Comment</TableHead>
              <TableHead>Author</TableHead>
              <TableHead>Video</TableHead>
              <TableHead>Posted</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((comment) => (
              <TableRow key={comment.id}>
                <TableCell className="max-w-sm whitespace-pre-wrap">{comment.body}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {comment.authorEmail}
                </TableCell>
                <TableCell className="max-w-[12rem] truncate">
                  <Link
                    to="/watch/$id"
                    params={{ id: comment.podcastId }}
                    className="hover:underline"
                  >
                    {comment.podcastTitle}
                  </Link>
                </TableCell>
                <TableCell>{formatDate(comment.createdAt)}</TableCell>
                <TableCell className="text-right">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      onConfirm({
                        title: "Delete this comment?",
                        description:
                          "This permanently removes the comment and its replies. This cannot be undone.",
                        action: () => deleteMutation.mutate(comment.id),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  No comments found.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

const REASON_LABELS = new Map(REPORT_REASONS.map((r) => [r.value, r.label] as const));

function ReportsSection({ onConfirm }: { onConfirm: (confirm: Confirm) => void }) {
  const [query, setQuery] = useState("");
  const [includeResolved, setIncludeResolved] = useState(false);
  const [sort, setSort] = useState<"most" | "recent">("most");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListReports);
  const resolve = useServerFn(adminResolveReports);
  const removeVideo = useServerFn(adminDeleteVideo);
  const removeComment = useServerFn(adminDeleteComment);

  const reports = useQuery({
    queryKey: ["admin", "reports", includeResolved],
    queryFn: () => list({ data: { includeResolved } }),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["admin"] });

  const resolveMutation = useMutation({
    mutationFn: (input: {
      targetType: "video" | "comment";
      targetId: string;
      status: "reviewed" | "dismissed";
    }) => resolve({ data: input }),
    onSuccess: () => {
      toast.success("Report cleared from the active list");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const deleteMutation = useMutation({
    mutationFn: async (group: AdminReportGroup) => {
      if (group.targetType === "video") await removeVideo({ data: { id: group.targetId } });
      else await removeComment({ data: { id: group.targetId } });
      await resolve({
        data: { targetType: group.targetType, targetId: group.targetId, status: "reviewed" },
      });
    },
    onSuccess: () => {
      toast.success("Reported content deleted");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = reports.data ?? [];
    const filtered = q
      ? all.filter(
          (r) =>
            r.contentTitle.toLowerCase().includes(q) ||
            (r.contentPreview ?? "").toLowerCase().includes(q) ||
            r.reporters.some((email) => email.toLowerCase().includes(q)) ||
            r.reasons.some((reason) =>
              (REASON_LABELS.get(reason.reason) ?? "").toLowerCase().includes(q),
            ),
        )
      : all;
    return [...filtered].sort((a, b) =>
      sort === "most"
        ? b.count - a.count || b.lastReportedAt.localeCompare(a.lastReportedAt)
        : b.lastReportedAt.localeCompare(a.lastReportedAt),
    );
  }, [reports.data, query, sort]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} placeholder="Search content, reason or reporter…" />
        <Button
          size="sm"
          variant={sort === "most" ? "default" : "outline"}
          onClick={() => setSort(sort === "most" ? "recent" : "most")}
        >
          Sort: {sort === "most" ? "Most reported" : "Most recent"}
        </Button>
        <Button
          size="sm"
          variant={includeResolved ? "default" : "outline"}
          onClick={() => setIncludeResolved(!includeResolved)}
        >
          {includeResolved ? "Showing all" : "Active only"}
        </Button>
      </div>

      {reports.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reported content</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Reasons</TableHead>
              <TableHead>Reports</TableHead>
              <TableHead>Reported by</TableHead>
              <TableHead>Last report</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((group) => (
              <TableRow key={`${group.targetType}-${group.targetId}`}>
                <TableCell className="max-w-sm">
                  {group.podcastId ? (
                    <Link
                      to="/watch/$id"
                      params={{ id: group.podcastId }}
                      {...(group.targetType === "comment"
                        ? { hash: `comment-${group.targetId}` }
                        : {})}
                      className="font-medium hover:underline"
                    >
                      {group.contentTitle}
                    </Link>
                  ) : (
                    <span className="font-medium">{group.contentTitle}</span>
                  )}
                  {group.contentPreview ? (
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {group.contentPreview}
                    </p>
                  ) : null}
                  {!group.exists ? (
                    <span className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                      already deleted
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="capitalize">{group.targetType}</TableCell>
                <TableCell className="text-xs">
                  {group.reasons
                    .map((r) => `${REASON_LABELS.get(r.reason) ?? r.reason} (${r.count})`)
                    .join(", ")}
                </TableCell>
                <TableCell className="font-semibold">{group.count}</TableCell>
                <TableCell className="max-w-[12rem] text-xs text-muted-foreground">
                  {group.reporters.join(", ")}
                </TableCell>
                <TableCell>{formatDate(group.lastReportedAt)}</TableCell>
                <TableCell className="space-x-2 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        targetType: group.targetType,
                        targetId: group.targetId,
                        status: "dismissed",
                      })
                    }
                  >
                    <Check className="mr-1 h-4 w-4" /> Dismiss
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={deleteMutation.isPending || !group.exists}
                    onClick={() =>
                      onConfirm({
                        title:
                          group.targetType === "video"
                            ? `Delete “${group.contentTitle}”?`
                            : "Delete this comment?",
                        description:
                          group.targetType === "video"
                            ? "This permanently removes the video from the database and Cloudflare Stream. This cannot be undone."
                            : "This permanently removes the comment and its replies. This cannot be undone.",
                        action: () => deleteMutation.mutate(group),
                      })
                    }
                  >
                    <Trash2 className="mr-1 h-4 w-4" /> Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-muted-foreground">
                  No reports found.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

function BadgesSection() {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListBadgeUsers);
  const toggle = useServerFn(adminToggleBadge);

  const users = useQuery({
    queryKey: ["admin", "badge-users"],
    queryFn: () => list({ data: undefined as never }),
  });

  const toggleMutation = useMutation({
    mutationFn: (input: { userId: string; badge: BadgeKind; granted: boolean }) =>
      toggle({ data: input }),
    onSuccess: (_data, vars) => {
      toast.success(
        `${vars.badge === "founder" ? "Founder" : "Verified"} badge ${vars.granted ? "granted" : "removed"}`,
      );
      void queryClient.invalidateQueries({ queryKey: ["admin", "badge-users"] });
      void queryClient.invalidateQueries({ queryKey: ["user-badges"] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = users.data ?? [];
    return q ? all.filter((u) => u.email.toLowerCase().includes(q)) : all;
  }, [users.data, query]);

  return (
    <div>
      <SearchBox value={query} onChange={setQuery} placeholder="Search by email…" />
      {users.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Badges</TableHead>
              <TableHead>Signed up</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((user) => {
              const hasFounder = user.badges.includes("founder");
              const hasVerified = user.badges.includes("verified");
              return (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.email}</TableCell>
                  <TableCell>
                    {user.badges.length > 0 ? (
                      <BadgeIcons badges={user.badges} size={18} />
                    ) : (
                      <span className="text-xs text-muted-foreground">None</span>
                    )}
                  </TableCell>
                  <TableCell>{formatDate(user.createdAt)}</TableCell>
                  <TableCell className="space-x-2 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      variant={hasFounder ? "default" : "outline"}
                      disabled={toggleMutation.isPending}
                      onClick={() =>
                        toggleMutation.mutate({
                          userId: user.id,
                          badge: "founder",
                          granted: !hasFounder,
                        })
                      }
                    >
                      {hasFounder ? "Remove Founder" : "Grant Founder"}
                    </Button>
                    <Button
                      size="sm"
                      variant={hasVerified ? "default" : "outline"}
                      disabled={toggleMutation.isPending}
                      onClick={() =>
                        toggleMutation.mutate({
                          userId: user.id,
                          badge: "verified",
                          granted: !hasVerified,
                        })
                      }
                    >
                      {hasVerified ? "Remove Verified" : "Grant Verified"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-muted-foreground">
                  No users found.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}

const STATUS_STYLES: Record<string, string> = {
  approved: "text-emerald-400",
  exempt: "text-emerald-400",
  pending: "text-amber-400",
  rejected: "text-amber-400",
  needs_review: "text-amber-400",
  expired: "text-muted-foreground",
  not_started: "text-muted-foreground",
  identity_banned: "text-destructive",
};

function statusLabel(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function FunnelBlock() {
  const funnel = useServerFn(adminVerificationFunnel);
  const { data, isLoading } = useQuery({
    queryKey: ["admin", "verification-funnel"],
    queryFn: () => funnel({ data: undefined as never }),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;
  const { totals, weeks } = data as VerificationFunnel;

  const pct = (part: number, whole: number) =>
    whole > 0 ? `${Math.round((part / whole) * 100)}%` : "—";

  const cards: { label: string; value: number | string; sub?: string }[] = [
    { label: "Opened the gate", value: totals.opened },
    {
      label: "Started",
      value: totals.started,
      sub: `${pct(totals.started, totals.opened)} of opened`,
    },
    {
      label: "Finished",
      value: totals.finished,
      sub: `${pct(totals.finished, totals.started)} of started`,
    },
    { label: "Approved", value: totals.approved },
    { label: "Rejected", value: totals.rejected },
    { label: "Needs review", value: totals.needsReview },
  ];

  return (
    <div className="mb-6 rounded-lg border border-border p-4">
      <p className="mb-3 font-display text-sm font-medium uppercase tracking-wide text-muted-foreground">
        KYC funnel
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => (
          <div key={c.label} className="rounded-md border border-border bg-secondary/40 p-3">
            <p className="text-xs text-muted-foreground">{c.label}</p>
            <p className="font-display text-2xl">{c.value}</p>
            {c.sub ? <p className="text-xs text-muted-foreground">{c.sub}</p> : null}
          </div>
        ))}
      </div>
      <div className="mt-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Week</TableHead>
              <TableHead>Opened</TableHead>
              <TableHead>Started</TableHead>
              <TableHead>Approved</TableHead>
              <TableHead>Rejected</TableHead>
              <TableHead>Needs review</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {weeks.map((w) => (
              <TableRow key={w.weekStart}>
                <TableCell>Week of {formatDate(w.weekStart)}</TableCell>
                <TableCell>{w.opened}</TableCell>
                <TableCell>{w.started}</TableCell>
                <TableCell>{w.approved}</TableCell>
                <TableCell>{w.rejected}</TableCell>
                <TableCell>{w.needsReview}</TableCell>
              </TableRow>
            ))}
            {weeks.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground">
                  No data yet — counting starts now.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function VerificationSection({ onConfirm }: { onConfirm: (confirm: Confirm) => void }) {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const list = useServerFn(adminListVerifications);
  const approve = useServerFn(adminApproveVerification);
  const reset = useServerFn(adminResetVerification);
  const removeExemption = useServerFn(adminRemoveExemption);
  const ban = useServerFn(adminIdentityBan);
  const lift = useServerFn(adminLiftBan);

  const verifications = useQuery({
    queryKey: ["admin", "verifications"],
    queryFn: () => list({ data: undefined as never }),
  });

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ["admin", "verifications"] });

  const approveMutation = useMutation({
    mutationFn: (userId: string) => approve({ data: { userId } }),
    onSuccess: () => {
      toast.success("Approved manually");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const resetMutation = useMutation({
    mutationFn: (userId: string) => reset({ data: { userId } }),
    onSuccess: () => {
      toast.success("Attempts reset");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const removeExemptionMutation = useMutation({
    mutationFn: (userId: string) => removeExemption({ data: { userId } }),
    onSuccess: () => {
      toast.success("Exemption removed");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const banMutation = useMutation({
    mutationFn: (input: { userId: string }) => ban({ data: input }),
    onSuccess: () => {
      toast.success("Identity ban applied");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const liftMutation = useMutation({
    mutationFn: (banId: string) => lift({ data: { banId } }),
    onSuccess: () => {
      toast.success("Ban lifted");
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = verifications.data ?? [];
    return q ? all.filter((v) => v.email.toLowerCase().includes(q)) : all;
  }, [verifications.data, query]);

  return (
    <div>
      <FunnelBlock />
      <SearchBox value={query} onChange={setQuery} placeholder="Search by email…" />
      {verifications.isLoading ? (
        <Loading />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead>Session started</TableHead>
              <TableHead>vendor_data</TableHead>
              <TableHead>Ban</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((v: AdminVerificationRow) => (
              <TableRow key={v.userId}>
                <TableCell className="font-medium">{v.email}</TableCell>
                <TableCell>
                  <span className={STATUS_STYLES[v.status] ?? ""}>{statusLabel(v.status)}</span>
                  {v.lastDecisionReason ? (
                    <span className="block text-xs text-muted-foreground">{v.lastDecisionReason}</span>
                  ) : null}
                </TableCell>
                <TableCell>{v.attempts}</TableCell>
                <TableCell>{v.sessionStartedAt ? formatDate(v.sessionStartedAt) : "—"}</TableCell>
                <TableCell className="font-mono text-xs">{v.userId}</TableCell>
                <TableCell>
                  {v.activeBanId ? (
                    <span className="text-destructive">
                      #{v.activeBanNumber}
                      {v.activeBanExpiresAt
                        ? ` — until ${formatDate(v.activeBanExpiresAt)}`
                        : " — permanent"}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="space-x-2 text-right whitespace-nowrap">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={
                      approveMutation.isPending ||
                      v.status === "approved" ||
                      v.status === "exempt"
                    }
                    onClick={() => approveMutation.mutate(v.userId)}
                  >
                    <Check className="mr-1 h-4 w-4" /> Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={resetMutation.isPending || v.attempts === 0}
                    onClick={() => resetMutation.mutate(v.userId)}
                  >
                    <RotateCcw className="mr-1 h-4 w-4" /> Reset
                  </Button>
                  {v.status === "exempt" && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={removeExemptionMutation.isPending}
                      onClick={() =>
                        onConfirm({
                          title: `Remove the exemption for ${v.email}?`,
                          description:
                            "They will need to verify their identity before their next upload.",
                          action: () => removeExemptionMutation.mutate(v.userId),
                        })
                      }
                    >
                      Remove exemption
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={liftMutation.isPending || !v.activeBanId}
                    onClick={() =>
                      onConfirm({
                        title: `Lift the identity ban for ${v.email}?`,
                        description:
                          "This removes the face from the identity partner's blocklist and restores upload access immediately.",
                        action: () => liftMutation.mutate(v.activeBanId!),
                      })
                    }
                  >
                    <Check className="mr-1 h-4 w-4" /> Lift ban
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={banMutation.isPending}
                    onClick={() =>
                      onConfirm({
                        title: `Identity ban ${v.email}?`,
                        description:
                          "This blocks uploads for this account immediately. The first ban lasts one year and adds their face to the identity partner's blocklist; a second ban is permanent. They can still watch videos.",
                        action: () => banMutation.mutate({ userId: v.userId }),
                      })
                    }
                  >
                    <Ban className="mr-1 h-4 w-4" /> Identity ban
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-muted-foreground">
                  No verification records yet.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
