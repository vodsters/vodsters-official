import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type ChannelProfile = {
  userId: string;
  displayName: string;
  handle: string;
  description: string | null;
  links: string[];
  avatarUrl: string | null;
  bannerUrl: string | null;
};

const HANDLE_RE = /^[a-z0-9._]{3,30}$/;

function normalizeHandle(value: string): string {
  return value.trim().replace(/^@+/, "").toLowerCase();
}

type ProfileRow = {
  user_id: string;
  display_name: string;
  handle: string;
  description: string | null;
  link_1: string | null;
  link_2: string | null;
  avatar_url: string | null;
  banner_url: string | null;
};

function toProfile(row: ProfileRow): ChannelProfile {
  return {
    userId: row.user_id,
    displayName: row.display_name,
    handle: row.handle,
    description: row.description,
    links: [row.link_1, row.link_2].filter(
      (l): l is string => typeof l === "string" && l.trim().length > 0,
    ),
    avatarUrl: row.avatar_url ?? null,
    bannerUrl: row.banner_url ?? null,
  };
}

const PROFILE_SELECT =
  "user_id, display_name, handle, description, link_1, link_2, avatar_url, banner_url";

/**
 * Public lookup by handle. Falls back to resolving the value as a legacy
 * channel name so old name-based links keep working.
 */
export const getChannelProfileByHandle = createServerFn({ method: "GET" })
  .inputValidator((input) => z.object({ handle: z.string().min(1).max(120) }).parse(input))
  .handler(async ({ data }): Promise<ChannelProfile | null> => {
    const { createPublicClient } = await import("./public-client.server");
    const client = createPublicClient();
    const handle = normalizeHandle(data.handle);

    const { data: byHandle } = await client
      .from("channel_profiles")
      .select(PROFILE_SELECT)
      .ilike("handle", handle)
      .maybeSingle();

    if (byHandle) return toProfile(byHandle as ProfileRow);

    // Legacy: the URL segment is a channel display name.
    const raw = decodeURIComponent(data.handle).replace(/^@+/, "");
    const { data: podcast } = await client
      .from("podcasts")
      .select("user_id, channel_name")
      .eq("visibility", "Public")
      .eq("status", "ready")
      .eq("channel_name", raw)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!podcast) return null;

    const { data: byUser } = await client
      .from("channel_profiles")
      .select(PROFILE_SELECT)
      .eq("user_id", podcast.user_id)
      .maybeSingle();

    if (byUser) return toProfile(byUser as ProfileRow);

    return {
      userId: podcast.user_id as string,
      displayName: (podcast.channel_name as string | null) ?? raw,
      handle: raw.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "creator",
      description: null,
      links: [],
      avatarUrl: null,
      bannerUrl: null,
    };
  });

/** The signed-in creator's own profile, created on demand if missing. */
export const getMyChannelProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ChannelProfile> => {
    const { data: existing, error } = await context.supabase
      .from("channel_profiles")
      .select(PROFILE_SELECT)
      .eq("user_id", context.userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (existing) return toProfile(existing as ProfileRow);

    const meta = (context.claims as Record<string, unknown> | undefined) ?? {};
    const metaName =
      typeof meta["name"] === "string"
        ? (meta["name"] as string)
        : typeof meta["email"] === "string"
          ? (meta["email"] as string).split("@")[0]!
          : "Creator";

    const base = metaName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() || "creator";
    let handle = base.length < 3 ? `${base}creator` : base;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = attempt === 0 ? handle : `${handle}${attempt + 1}`;
      const { data: inserted, error: insertError } = await context.supabase
        .from("channel_profiles")
        .insert({ user_id: context.userId, display_name: metaName, handle: candidate })
        .select(PROFILE_SELECT)
        .maybeSingle();

      if (!insertError && inserted) return toProfile(inserted as ProfileRow);
      if (insertError && insertError.code !== "23505") throw new Error(insertError.message);
    }

    throw new Error("Could not create a channel profile. Please try a different handle.");
  });

const linkSchema = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/\S+\.\S+/.test(v), {
    message: "Links must start with http:// or https://",
  });

const updateSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  handle: z.string().trim().min(1).max(40),
  description: z.string().trim().max(1000),
  links: z.array(linkSchema).max(2),
});

export const updateMyChannelProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => updateSchema.parse(input))
  .handler(async ({ data, context }): Promise<ChannelProfile> => {
    const handle = normalizeHandle(data.handle);
    if (!HANDLE_RE.test(handle)) {
      throw new Error(
        "Handles can use 3–30 lowercase letters, numbers, dots or underscores.",
      );
    }

    const links = data.links.map((l) => l.trim());

    const { data: row, error } = await context.supabase
      .from("channel_profiles")
      .upsert(
        {
          user_id: context.userId,
          display_name: data.displayName,
          handle,
          description: data.description || null,
          link_1: links[0] || null,
          link_2: links[1] || null,
        },
        { onConflict: "user_id" },
      )
      .select(PROFILE_SELECT)
      .maybeSingle();

    if (error) {
      if (error.code === "23505") throw new Error("That handle is already taken.");
      throw new Error(error.message);
    }
    if (!row) throw new Error("Could not save your channel details.");
    return toProfile(row as ProfileRow);
  });

const imageSchema = z.object({
  kind: z.enum(["avatar", "banner"]),
  path: z.string().min(1).max(400),
});

function ownedChannelImagePath(url: string | null, userId: string): string | null {
  const prefix = "/api/public/channel-images/";
  if (!url?.startsWith(prefix)) return null;
  const path = url.slice(prefix.length);
  if (!path || path.includes("..") || !path.startsWith(`${userId}/`)) return null;
  return path;
}

/** Saves a freshly uploaded channel image (already in the channel-images bucket). */
export const updateMyChannelImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => imageSchema.parse(input))
  .handler(async ({ data, context }): Promise<ChannelProfile> => {
    const path = data.path.replace(/^\/+/, "");
    if (path.includes("..") || !path.startsWith(`${context.userId}/`)) {
      throw new Error("Invalid image path");
    }

    const { data: previous, error: previousError } = await context.supabase
      .from("channel_profiles")
      .select("avatar_url, banner_url")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (previousError) throw new Error(previousError.message);

    const url = `/api/public/channel-images/${path}`;
    const patch =
      data.kind === "avatar" ? { avatar_url: url } : { banner_url: url };

    const { data: row, error } = await context.supabase
      .from("channel_profiles")
      .update(patch)
      .eq("user_id", context.userId)
      .select(PROFILE_SELECT)
      .maybeSingle();

    if (error || !row) {
      // The client uploaded this object before calling the server function.
      // Remove it if the profile could not be updated, so failed saves do not
      // leave an unreferenced image behind.
      const { error: cleanupError } = await context.supabase.storage
        .from("channel-images")
        .remove([path]);
      if (cleanupError) {
        console.error("[storage cleanup] Could not remove unsaved channel image", cleanupError.message);
      }
      if (error) throw new Error(error.message);
      throw new Error("Create your channel details before uploading images.");
    }

    const previousUrl = data.kind === "avatar" ? previous?.avatar_url : previous?.banner_url;
    const previousPath = ownedChannelImagePath(previousUrl ?? null, context.userId);
    const isStillUsed = [row.avatar_url, row.banner_url].some(
      (currentUrl) => ownedChannelImagePath(currentUrl, context.userId) === previousPath,
    );

    if (previousPath && previousPath !== path && !isStillUsed) {
      const { error: cleanupError } = await context.supabase.storage
        .from("channel-images")
        .remove([previousPath]);
      if (cleanupError) {
        console.error("[storage cleanup] Could not remove replaced channel image", cleanupError.message);
      }
    }

    return toProfile(row as ProfileRow);
  });
