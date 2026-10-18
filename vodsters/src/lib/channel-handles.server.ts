import type { SupabaseClient } from "@supabase/supabase-js";

/** Maps creator account IDs to their public channel handle + display name. */
export async function handlesFor(
  client: SupabaseClient,
  userIds: string[],
): Promise<Map<string, { handle: string; displayName: string; avatarUrl: string | null }>> {
  const map = new Map<
    string,
    { handle: string; displayName: string; avatarUrl: string | null }
  >();
  const unique = [...new Set(userIds.filter(Boolean))];
  if (unique.length === 0) return map;

  const { data } = await client
    .from("channel_profiles")
    .select("user_id, handle, display_name, avatar_url")
    .in("user_id", unique);

  for (const row of data ?? []) {
    map.set(row.user_id as string, {
      handle: row.handle as string,
      displayName: row.display_name as string,
      avatarUrl: (row.avatar_url as string | null) ?? null,
    });
  }
  return map;
}

export type WithHandle<T> = T & { channel_handle: string | null };

/** Overlays the creator's current display name and handle onto podcast rows. */
export async function attachHandles<
  T extends { user_id: string; channel_name: string | null; channel_avatar?: string | null },
>(client: SupabaseClient, rows: T[]): Promise<WithHandle<T>[]> {
  const map = await handlesFor(
    client,
    rows.map((r) => r.user_id),
  );
  return rows.map((row) => {
    const profile = map.get(row.user_id);
    return {
      ...row,
      channel_name: profile?.displayName ?? row.channel_name,
      channel_avatar: profile?.avatarUrl ?? row.channel_avatar ?? null,
      channel_handle: profile?.handle ?? null,
    };
  });
}
