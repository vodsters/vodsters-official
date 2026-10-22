import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type CommentAuthor = {
  userId: string;
  name: string;
  handle: string | null;
  avatarUrl: string | null;
};

export type CommentNode = {
  id: string;
  body: string;
  createdAt: string;
  edited: boolean;
  author: CommentAuthor;
  replies: CommentNode[];
};

type Row = {
  id: string;
  parent_id: string | null;
  user_id: string;
  body: string;
  edited: boolean;
  created_at: string;
};

const bodySchema = z.string().trim().min(1).max(2000);

export const listPodcastComments = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ podcastId: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<{ comments: CommentNode[]; total: number }> => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: rows, error } = await client
      .from("podcast_comments")
      .select("id, parent_id, user_id, body, edited, created_at")
      .eq("podcast_id", data.podcastId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(error.message);
    const list = (rows ?? []) as Row[];
    if (list.length === 0) return { comments: [], total: 0 };

    const authorIds = [...new Set(list.map((r) => r.user_id))];
    const { data: profiles } = await client
      .from("channel_profiles")
      .select("user_id, display_name, handle, avatar_url")
      .in("user_id", authorIds);

    const byId = new Map<string, CommentAuthor>();
    for (const p of profiles ?? []) {
      byId.set(p.user_id as string, {
        userId: p.user_id as string,
        name: (p.display_name as string) || "Vodsters user",
        handle: (p.handle as string) ?? null,
        avatarUrl: (p.avatar_url as string | null) ?? null,
      });
    }

    const author = (userId: string): CommentAuthor =>
      byId.get(userId) ?? { userId, name: "Vodsters user", handle: null, avatarUrl: null };

    const toNode = (row: Row): CommentNode => ({
      id: row.id,
      body: row.body,
      createdAt: row.created_at,
      edited: row.edited,
      author: author(row.user_id),
      replies: [],
    });

    const tops = list.filter((r) => r.parent_id === null).map(toNode);
    const index = new Map(tops.map((n) => [n.id, n]));
    for (const row of list) {
      if (!row.parent_id) continue;
      const parent = index.get(row.parent_id);
      if (parent) parent.replies.push(toNode(row));
    }
    for (const node of tops) {
      node.replies.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }

    return { comments: tops, total: list.length };
  });

export const addComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        podcastId: z.string().uuid(),
        parentId: z.string().uuid().nullable().optional(),
        body: bodySchema,
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("podcast_comments")
      .insert({
        podcast_id: data.podcastId,
        user_id: context.userId,
        parent_id: data.parentId ?? null,
        body: data.body,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);

    // Backfill the commenter's Google photo onto their channel profile so
    // their avatar displays next to comments (unless they have a custom one).
    const claims = (context.claims as Record<string, unknown> | undefined) ?? {};
    const userMeta =
      (claims["user_metadata"] as Record<string, unknown> | undefined) ?? claims;
    const picture =
      typeof userMeta["picture"] === "string"
        ? (userMeta["picture"] as string)
        : typeof userMeta["avatar_url"] === "string"
          ? (userMeta["avatar_url"] as string)
          : null;

    if (picture) {
      const { data: profile } = await context.supabase
        .from("channel_profiles")
        .select("user_id, avatar_url")
        .eq("user_id", context.userId)
        .maybeSingle();

      if (profile && !profile.avatar_url) {
        await context.supabase
          .from("channel_profiles")
          .update({ avatar_url: picture })
          .eq("user_id", context.userId);
      } else if (!profile) {
        const metaName =
          typeof userMeta["name"] === "string"
            ? (userMeta["name"] as string)
            : typeof userMeta["email"] === "string"
              ? (userMeta["email"] as string).split("@")[0]!
              : "Creator";
        const base = metaName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "creator";
        const handle = base.length < 3 ? `${base}creator` : base;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const candidate = attempt === 0 ? handle : `${handle}${attempt + 1}`;
          const { error: insertError } = await context.supabase
            .from("channel_profiles")
            .insert({
              user_id: context.userId,
              display_name: metaName,
              handle: candidate,
              avatar_url: picture,
            });
          if (!insertError || insertError.code !== "23505") break;
        }
      }
    }

    return { id: row.id as string };
  });

export const updateComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ id: z.string().uuid(), body: bodySchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("podcast_comments")
      .update({ body: data.body, edited: true })
      .eq("id", data.id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("podcast_comments")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);

    if (error) throw new Error(error.message);
    return { ok: true };
  });
