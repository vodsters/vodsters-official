import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const querySchema = z.object({
  q: z.string().trim().min(1).max(120),
  offset: z.number().int().min(0).max(100000).optional(),
});

const publicSelect =
  "id, user_id, title, description, category, r2_thumbnail_key, thumbnail_url, duration_seconds, views, channel_name, channel_avatar, created_at";

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, (m) => `\\${m}`);
}

/** Public, ready podcasts whose title or description matches the query. */
export const searchPodcasts = createServerFn({ method: "GET" })
  .inputValidator((input) => querySchema.parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();
    const pattern = `%${escapeIlike(data.q)}%`;

    const { data: rows, error } = await client
      .from("podcasts")
      .select(publicSelect)
      .eq("visibility", "Public")
      .eq("status", "ready")
      .or(`title.ilike.${pattern},description.ilike.${pattern}`)
      .order("views", { ascending: false })
      .order("id", { ascending: false })
      .range(data.offset ?? 0, (data.offset ?? 0) + 23);

    if (error) throw new Error(error.message);
    const { attachHandles } = await import("./channel-handles.server");
    const { publicR2Url } = await import("./r2-public.server");
    return (await attachHandles(client, rows ?? [])).map((row) => ({
      ...row,
      thumbnail_url: row.thumbnail_url ?? publicR2Url(row.r2_thumbnail_key),
    }));
  });

export type ChannelSearchResult = {
  userId: string;
  displayName: string;
  handle: string;
  avatarUrl: string | null;
  subscribers: number;
};

/** Channels whose display name or @handle matches the query. */
export const searchChannels = createServerFn({ method: "GET" })
  .inputValidator((input) => querySchema.parse(input))
  .handler(async ({ data }): Promise<ChannelSearchResult[]> => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();
    const pattern = `%${escapeIlike(data.q)}%`;

    const { data: profiles, error } = await client
      .from("channel_profiles")
      .select("user_id, display_name, handle, avatar_url")
      .or(`display_name.ilike.${pattern},handle.ilike.${pattern}`)
      .limit(10);

    if (error) throw new Error(error.message);

    const results: ChannelSearchResult[] = [];
    for (const profile of profiles ?? []) {
      const { data: countRow } = await client
        .from("subscriber_counts")
        .select("count")
        .eq("creator_id", profile.user_id)
        .maybeSingle();


      results.push({
        userId: profile.user_id,
        displayName: profile.display_name,
        handle: profile.handle,
        avatarUrl: profile.avatar_url ?? null,
        subscribers: countRow?.count ?? 0,
      });
    }
    return results;
  });
