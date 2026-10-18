import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const podcastSchema = z.object({ podcastId: z.string().uuid() });
const setSchema = z.object({
  podcastId: z.string().uuid(),
  value: z.enum(["like", "dislike"]).nullable(),
});

export const getVoteCounts = createServerFn({ method: "GET" })
  .inputValidator((input) => podcastSchema.parse(input))
  .handler(async ({ data }) => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();

    const { data: row, error } = await client
      .from("podcast_vote_counts")
      .select("likes, dislikes")
      .eq("podcast_id", data.podcastId)
      .maybeSingle();

    if (error) throw new Error(error.message);

    return { likes: row?.likes ?? 0, dislikes: row?.dislikes ?? 0 };

  });

export const getMyVote = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => podcastSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase
      .from("podcast_votes")
      .select("value")
      .eq("podcast_id", data.podcastId)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return { value: (row?.value as "like" | "dislike" | undefined) ?? null };
  });

export const setMyVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => setSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (data.value === null) {
      const { error } = await context.supabase
        .from("podcast_votes")
        .delete()
        .eq("podcast_id", data.podcastId)
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);
      return { value: null as "like" | "dislike" | null };
    }

    const { error } = await context.supabase
      .from("podcast_votes")
      .upsert(
        { podcast_id: data.podcastId, user_id: context.userId, value: data.value },
        { onConflict: "podcast_id,user_id" },
      );
    if (error) throw new Error(error.message);
    return { value: data.value as "like" | "dislike" | null };
  });
