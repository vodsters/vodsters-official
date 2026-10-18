CREATE TYPE public.report_target AS ENUM ('video', 'comment');
CREATE TYPE public.report_reason AS ENUM ('spam', 'harmful', 'sexual', 'hateful', 'other');
CREATE TYPE public.report_status AS ENUM ('open', 'reviewed', 'dismissed');

CREATE TABLE public.content_reports (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  reporter_id uuid NOT NULL,
  target_type public.report_target NOT NULL,
  target_id uuid NOT NULL,
  podcast_id uuid,
  reason public.report_reason NOT NULL,
  note text,
  status public.report_status NOT NULL DEFAULT 'open',
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (reporter_id, target_type, target_id)
);

CREATE INDEX content_reports_target_idx ON public.content_reports (target_type, target_id);
CREATE INDEX content_reports_status_idx ON public.content_reports (status);

GRANT INSERT ON public.content_reports TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.content_reports TO authenticated;
GRANT ALL ON public.content_reports TO service_role;

ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can submit their own reports"
ON public.content_reports FOR INSERT TO authenticated
WITH CHECK (auth.uid() = reporter_id AND NOT private.is_banned(auth.uid()));

CREATE POLICY "Admins can view all reports"
ON public.content_reports FOR SELECT TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can update reports"
ON public.content_reports FOR UPDATE TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (private.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can delete reports"
ON public.content_reports FOR DELETE TO authenticated
USING (private.has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_content_reports_updated_at
BEFORE UPDATE ON public.content_reports
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();