import { useEffect, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const user: User | null = session?.user ?? null;

  return {
    session,
    user,
    loading,
    isAuthenticated: Boolean(user),
    signOut: async () => {
      // Local scope: only this device signs out. A global sign-out revokes the
      // refresh tokens of every other session, which logs the user out of their
      // phone/other tabs unexpectedly.
      await supabase.auth.signOut({ scope: "local" });
    },
  };
}

export function getUserAvatar(user: User | null): string | null {
  const meta = user?.user_metadata as Record<string, unknown> | undefined;
  const url = meta?.["avatar_url"] ?? meta?.["picture"];
  return typeof url === "string" ? url : null;
}

export function getUserName(user: User | null): string {
  const meta = user?.user_metadata as Record<string, unknown> | undefined;
  const name = meta?.["full_name"] ?? meta?.["name"];
  return typeof name === "string" ? name : (user?.email ?? "Account");
}
