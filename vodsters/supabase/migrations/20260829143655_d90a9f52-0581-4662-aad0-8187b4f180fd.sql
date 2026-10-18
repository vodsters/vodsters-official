CREATE TYPE public.notification_type AS ENUM ('comment', 'reply', 'mention');

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  type public.notification_type NOT NULL,
  podcast_id uuid NOT NULL REFERENCES public.podcasts(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES public.podcast_comments(id) ON DELETE CASCADE,
  snippet text NOT NULL DEFAULT '',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read their own notifications"
  ON public.notifications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
  ON public.notifications FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications"
  ON public.notifications FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX notifications_user_created_idx ON public.notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON public.notifications (user_id) WHERE read = false;

CREATE OR REPLACE FUNCTION public.fanout_comment_notifications()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  owner_id uuid;
  parent_author uuid;
  snippet text;
  handle_match text;
  mentioned_id uuid;
  recipient uuid;
  recipients uuid[] := ARRAY[]::uuid[];
  kinds public.notification_type[] := ARRAY[]::public.notification_type[];
  idx int;
BEGIN
  snippet := left(NEW.body, 140);

  SELECT p.user_id INTO owner_id FROM public.podcasts p WHERE p.id = NEW.podcast_id;

  IF NEW.parent_id IS NOT NULL THEN
    SELECT c.user_id INTO parent_author FROM public.podcast_comments c WHERE c.id = NEW.parent_id;
  END IF;

  -- mentions first (most specific), then reply, then comment
  FOR handle_match IN
    SELECT DISTINCT m[1] FROM regexp_matches(NEW.body, '@([A-Za-z0-9_.-]{2,40})', 'g') AS m
  LOOP
    SELECT cp.user_id INTO mentioned_id
    FROM public.channel_profiles cp
    WHERE lower(cp.handle) = lower(handle_match)
    LIMIT 1;

    IF mentioned_id IS NOT NULL AND mentioned_id <> NEW.user_id AND NOT (mentioned_id = ANY(recipients)) THEN
      recipients := recipients || mentioned_id;
      kinds := kinds || 'mention'::public.notification_type;
    END IF;
  END LOOP;

  IF parent_author IS NOT NULL AND parent_author <> NEW.user_id AND NOT (parent_author = ANY(recipients)) THEN
    recipients := recipients || parent_author;
    kinds := kinds || 'reply'::public.notification_type;
  END IF;

  IF owner_id IS NOT NULL AND owner_id <> NEW.user_id AND NOT (owner_id = ANY(recipients)) THEN
    recipients := recipients || owner_id;
    kinds := kinds || (CASE WHEN NEW.parent_id IS NULL THEN 'comment' ELSE 'reply' END)::public.notification_type;
  END IF;

  IF array_length(recipients, 1) IS NULL THEN
    RETURN NEW;
  END IF;

  FOR idx IN 1..array_length(recipients, 1) LOOP
    recipient := recipients[idx];

    INSERT INTO public.notifications (user_id, actor_id, type, podcast_id, comment_id, snippet)
    VALUES (recipient, NEW.user_id, kinds[idx], NEW.podcast_id, NEW.id, snippet);

    DELETE FROM public.notifications n
    WHERE n.user_id = recipient
      AND n.id NOT IN (
        SELECT n2.id FROM public.notifications n2
        WHERE n2.user_id = recipient
        ORDER BY n2.created_at DESC
        LIMIT 30
      );
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE TRIGGER podcast_comments_notify
AFTER INSERT ON public.podcast_comments
FOR EACH ROW EXECUTE FUNCTION public.fanout_comment_notifications();