-- 1. Private schema for RLS helper functions (not exposed via the API)
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;

CREATE OR REPLACE FUNCTION private.is_banned(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.banned_users WHERE user_id = _user_id)
$$;

REVOKE ALL ON FUNCTION private.has_role(uuid, public.app_role) FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_banned(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_banned(uuid) TO authenticated, service_role;

-- 2. Recreate policies to use the private helpers
DROP POLICY IF EXISTS "Admins can create bans" ON public.banned_users;
DROP POLICY IF EXISTS "Admins can remove bans" ON public.banned_users;
DROP POLICY IF EXISTS "Admins can view bans" ON public.banned_users;
CREATE POLICY "Admins can create bans" ON public.banned_users FOR INSERT TO authenticated
  WITH CHECK (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can remove bans" ON public.banned_users FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can view bans" ON public.banned_users FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can read all roles" ON public.user_roles;
CREATE POLICY "Admins can read all roles" ON public.user_roles FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete any podcast" ON public.podcasts;
DROP POLICY IF EXISTS "Admins can view all podcasts" ON public.podcasts;
DROP POLICY IF EXISTS "Users can create their own podcasts" ON public.podcasts;
CREATE POLICY "Admins can delete any podcast" ON public.podcasts FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can view all podcasts" ON public.podcasts FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can create their own podcasts" ON public.podcasts FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id) AND NOT private.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Admins can delete any comment" ON public.podcast_comments;
DROP POLICY IF EXISTS "Admins can view all comments" ON public.podcast_comments;
DROP POLICY IF EXISTS "Users can create their own comments" ON public.podcast_comments;
CREATE POLICY "Admins can delete any comment" ON public.podcast_comments FOR DELETE TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can view all comments" ON public.podcast_comments FOR SELECT TO authenticated
  USING (private.has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can create their own comments" ON public.podcast_comments FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id) AND NOT private.is_banned(auth.uid()));

DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);
DROP FUNCTION IF EXISTS public.is_banned(uuid);

-- 3. Lock down trigger helper functions
REVOKE ALL ON FUNCTION public.enforce_comment_depth() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fanout_comment_notifications() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_podcast_views() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;

-- 4. Subscriber counts without exposing raw subscription rows
CREATE TABLE IF NOT EXISTS public.subscriber_counts (
  creator_id uuid PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.subscriber_counts TO anon, authenticated;
GRANT ALL ON public.subscriber_counts TO service_role;
ALTER TABLE public.subscriber_counts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Anyone can read subscriber counts" ON public.subscriber_counts;
CREATE POLICY "Anyone can read subscriber counts" ON public.subscriber_counts FOR SELECT
  TO anon, authenticated USING (true);

CREATE OR REPLACE FUNCTION public.sync_subscriber_counts()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.subscriber_counts (creator_id, count, updated_at)
    VALUES (NEW.creator_id, 1, now())
    ON CONFLICT (creator_id) DO UPDATE
      SET count = public.subscriber_counts.count + 1, updated_at = now();
    RETURN NEW;
  ELSE
    UPDATE public.subscriber_counts
      SET count = GREATEST(count - 1, 0), updated_at = now()
      WHERE creator_id = OLD.creator_id;
    RETURN OLD;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_subscriber_counts() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS subscriptions_count_sync ON public.subscriptions;
CREATE TRIGGER subscriptions_count_sync
AFTER INSERT OR DELETE ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.sync_subscriber_counts();

INSERT INTO public.subscriber_counts (creator_id, count, updated_at)
SELECT creator_id, count(*), now() FROM public.subscriptions GROUP BY creator_id
ON CONFLICT (creator_id) DO UPDATE SET count = EXCLUDED.count, updated_at = now();

-- 5. Remove anonymous read access to raw subscription rows
DROP POLICY IF EXISTS "Anyone can count subscribers" ON public.subscriptions;
REVOKE SELECT ON public.subscriptions FROM anon;