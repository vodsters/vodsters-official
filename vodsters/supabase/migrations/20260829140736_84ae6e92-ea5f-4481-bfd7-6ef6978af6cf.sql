CREATE TABLE public.podcast_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  podcast_id uuid NOT NULL REFERENCES public.podcasts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  parent_id uuid REFERENCES public.podcast_comments(id) ON DELETE CASCADE,
  body text NOT NULL,
  edited boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

GRANT SELECT ON public.podcast_comments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.podcast_comments TO authenticated;
GRANT ALL ON public.podcast_comments TO service_role;

ALTER TABLE public.podcast_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read comments on public ready podcasts"
ON public.podcast_comments FOR SELECT
TO anon, authenticated
USING (EXISTS (
  SELECT 1 FROM public.podcasts p
  WHERE p.id = podcast_comments.podcast_id
    AND p.status = 'ready'
    AND p.visibility = 'Public'
));

CREATE POLICY "Users can create their own comments"
ON public.podcast_comments FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own comments"
ON public.podcast_comments FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments"
ON public.podcast_comments FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

CREATE INDEX podcast_comments_podcast_created_idx
  ON public.podcast_comments (podcast_id, created_at DESC);
CREATE INDEX podcast_comments_parent_idx
  ON public.podcast_comments (parent_id);

CREATE TRIGGER update_podcast_comments_updated_at
BEFORE UPDATE ON public.podcast_comments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.enforce_comment_depth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parent_parent uuid;
  parent_podcast uuid;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT parent_id, podcast_id INTO parent_parent, parent_podcast
  FROM public.podcast_comments WHERE id = NEW.parent_id;

  IF parent_podcast IS NULL THEN
    RAISE EXCEPTION 'Parent comment not found';
  END IF;

  IF parent_parent IS NOT NULL THEN
    RAISE EXCEPTION 'Replies can only be one level deep';
  END IF;

  IF parent_podcast <> NEW.podcast_id THEN
    RAISE EXCEPTION 'Reply must belong to the same podcast';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER podcast_comments_depth_check
BEFORE INSERT OR UPDATE ON public.podcast_comments
FOR EACH ROW EXECUTE FUNCTION public.enforce_comment_depth();