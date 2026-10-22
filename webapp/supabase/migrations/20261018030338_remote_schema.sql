


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






CREATE SCHEMA IF NOT EXISTS "drizzle";


ALTER SCHEMA "drizzle" OWNER TO "postgres";


CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "public"."app_role" AS ENUM (
    'admin',
    'moderator',
    'user'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."badge_kind" AS ENUM (
    'founder',
    'verified'
);


ALTER TYPE "public"."badge_kind" OWNER TO "postgres";


CREATE TYPE "public"."notification_type" AS ENUM (
    'comment',
    'reply',
    'mention',
    'new_video'
);


ALTER TYPE "public"."notification_type" OWNER TO "postgres";


CREATE TYPE "public"."report_reason" AS ENUM (
    'spam',
    'harmful',
    'sexual',
    'hateful',
    'other'
);


ALTER TYPE "public"."report_reason" OWNER TO "postgres";


CREATE TYPE "public"."report_status" AS ENUM (
    'open',
    'reviewed',
    'dismissed'
);


ALTER TYPE "public"."report_status" OWNER TO "postgres";


CREATE TYPE "public"."report_target" AS ENUM (
    'video',
    'comment'
);


ALTER TYPE "public"."report_target" OWNER TO "postgres";


CREATE TYPE "public"."verification_event_kind" AS ENUM (
    'gate_opened',
    'session_started',
    'decision_approved',
    'decision_rejected',
    'decision_needs_review'
);


ALTER TYPE "public"."verification_event_kind" OWNER TO "postgres";


CREATE TYPE "public"."verification_status" AS ENUM (
    'not_started',
    'pending',
    'approved',
    'rejected',
    'needs_review',
    'expired',
    'identity_banned',
    'exempt'
);


ALTER TYPE "public"."verification_status" OWNER TO "postgres";


CREATE TYPE "public"."vote_value" AS ENUM (
    'like',
    'dislike'
);


ALTER TYPE "public"."vote_value" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;


ALTER FUNCTION "private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."is_banned"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (SELECT 1 FROM public.banned_users WHERE user_id = _user_id)
$$;


ALTER FUNCTION "private"."is_banned"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."enforce_comment_depth"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."enforce_comment_depth"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fanout_comment_notifications"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."fanout_comment_notifications"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."increment_podcast_views"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  UPDATE public.podcasts
  SET views = views + 1
  WHERE id = NEW.podcast_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."increment_podcast_views"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_podcast_vote_counts"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  target uuid;
BEGIN
  target := COALESCE(NEW.podcast_id, OLD.podcast_id);

  INSERT INTO public.podcast_vote_counts (podcast_id, likes, dislikes, updated_at)
  SELECT target,
         COUNT(*) FILTER (WHERE v.value = 'like'),
         COUNT(*) FILTER (WHERE v.value = 'dislike'),
         now()
  FROM public.podcast_votes v
  WHERE v.podcast_id = target
  ON CONFLICT (podcast_id) DO UPDATE
    SET likes = EXCLUDED.likes,
        dislikes = EXCLUDED.dislikes,
        updated_at = now();

  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "public"."sync_podcast_vote_counts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_subscriber_counts"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."sync_subscriber_counts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
    "id" integer NOT NULL,
    "hash" "text" NOT NULL,
    "created_at" bigint
);


ALTER TABLE "drizzle"."__drizzle_migrations" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "drizzle"."__drizzle_migrations_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "drizzle"."__drizzle_migrations_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "drizzle"."__drizzle_migrations_id_seq" OWNED BY "drizzle"."__drizzle_migrations"."id";



CREATE TABLE IF NOT EXISTS "public"."banned_users" (
    "user_id" "uuid" NOT NULL,
    "email" "text",
    "reason" "text",
    "banned_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."banned_users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."channel_profiles" (
    "user_id" "uuid" NOT NULL,
    "display_name" "text" NOT NULL,
    "handle" "text" NOT NULL,
    "description" "text",
    "link_1" "text",
    "link_2" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "avatar_url" "text",
    "banner_url" "text"
);


ALTER TABLE "public"."channel_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."content_reports" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "reporter_id" "uuid" NOT NULL,
    "target_type" "public"."report_target" NOT NULL,
    "target_id" "uuid" NOT NULL,
    "podcast_id" "uuid",
    "reason" "public"."report_reason" NOT NULL,
    "note" "text",
    "status" "public"."report_status" DEFAULT 'open'::"public"."report_status" NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."content_reports" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."creator_verification" (
    "user_id" "uuid" NOT NULL,
    "status" "public"."verification_status" DEFAULT 'not_started'::"public"."verification_status" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "didit_session_id" "text",
    "didit_user_uuid" "text",
    "session_started_at" timestamp with time zone,
    "last_decision_reason" "text",
    "consent_at" timestamp with time zone,
    "consent_version" "text",
    "upload_blocked" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."creator_verification" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."didit_webhook_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_key" "text" NOT NULL,
    "session_id" "text",
    "status" "text",
    "environment" "text",
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."didit_webhook_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."identity_bans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "didit_session_id" "text",
    "didit_blocklist_entry_id" "text",
    "ban_number" integer DEFAULT 1 NOT NULL,
    "banned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "lifted_at" timestamp with time zone,
    "created_by" "uuid",
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."identity_bans" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "actor_id" "uuid" NOT NULL,
    "type" "public"."notification_type" NOT NULL,
    "podcast_id" "uuid" NOT NULL,
    "comment_id" "uuid",
    "snippet" "text" DEFAULT ''::"text" NOT NULL,
    "read" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."podcast_comments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "podcast_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "parent_id" "uuid",
    "body" "text" NOT NULL,
    "edited" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."podcast_comments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."podcast_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "podcast_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_watched_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "visitor_id" "text",
    CONSTRAINT "podcast_views_identity_check" CHECK (((("user_id" IS NOT NULL) AND ("visitor_id" IS NULL)) OR (("user_id" IS NULL) AND ("visitor_id" IS NOT NULL))))
);


ALTER TABLE "public"."podcast_views" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."podcast_vote_counts" (
    "podcast_id" "uuid" NOT NULL,
    "likes" integer DEFAULT 0 NOT NULL,
    "dislikes" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."podcast_vote_counts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."podcast_votes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "podcast_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "value" "public"."vote_value" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."podcast_votes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."podcasts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "category" "text" DEFAULT 'Entertainment'::"text" NOT NULL,
    "cloudflare_uid" "text" NOT NULL,
    "customer_subdomain" "text",
    "thumbnail_url" "text",
    "duration_seconds" numeric,
    "visibility" "text" DEFAULT 'Public'::"text" NOT NULL,
    "status" "text" DEFAULT 'processing'::"text" NOT NULL,
    "views" integer DEFAULT 0 NOT NULL,
    "channel_name" "text",
    "channel_avatar" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "og_image_url" "text",
    "discord_announced_at" timestamp with time zone,
    CONSTRAINT "podcasts_status_check" CHECK (("status" = ANY (ARRAY['uploading'::"text", 'processing'::"text", 'ready'::"text", 'error'::"text"]))),
    CONSTRAINT "podcasts_visibility_check" CHECK (("visibility" = ANY (ARRAY['Public'::"text", 'Unlisted'::"text", 'Private'::"text"])))
);


ALTER TABLE "public"."podcasts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscriber_counts" (
    "creator_id" "uuid" NOT NULL,
    "count" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."subscriber_counts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "subscriber_id" "uuid" NOT NULL,
    "creator_id" "uuid" NOT NULL,
    "channel_name" "text",
    "channel_avatar" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "notify" "text" DEFAULT 'all'::"text" NOT NULL,
    CONSTRAINT "subscriptions_no_self_follow" CHECK (("subscriber_id" <> "creator_id")),
    CONSTRAINT "subscriptions_notify_check" CHECK (("notify" = ANY (ARRAY['all'::"text", 'none'::"text"])))
);


ALTER TABLE "public"."subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."upload_confirmations" (
    "user_id" "uuid" NOT NULL,
    "accepted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "text_version" "text" NOT NULL
);


ALTER TABLE "public"."upload_confirmations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_activity_days" (
    "user_id" "uuid" NOT NULL,
    "day" "date" DEFAULT (("now"() AT TIME ZONE 'utc'::"text"))::"date" NOT NULL
);


ALTER TABLE "public"."user_activity_days" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_badges" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "badge" "public"."badge_kind" NOT NULL,
    "granted_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_badges" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."verification_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "kind" "public"."verification_event_kind" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."verification_events" OWNER TO "postgres";


ALTER TABLE ONLY "drizzle"."__drizzle_migrations" ALTER COLUMN "id" SET DEFAULT "nextval"('"drizzle"."__drizzle_migrations_id_seq"'::"regclass");



ALTER TABLE ONLY "drizzle"."__drizzle_migrations"
    ADD CONSTRAINT "__drizzle_migrations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."banned_users"
    ADD CONSTRAINT "banned_users_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."channel_profiles"
    ADD CONSTRAINT "channel_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."content_reports"
    ADD CONSTRAINT "content_reports_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."content_reports"
    ADD CONSTRAINT "content_reports_reporter_id_target_type_target_id_key" UNIQUE ("reporter_id", "target_type", "target_id");



ALTER TABLE ONLY "public"."creator_verification"
    ADD CONSTRAINT "creator_verification_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."didit_webhook_events"
    ADD CONSTRAINT "didit_webhook_events_event_key_key" UNIQUE ("event_key");



ALTER TABLE ONLY "public"."didit_webhook_events"
    ADD CONSTRAINT "didit_webhook_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."identity_bans"
    ADD CONSTRAINT "identity_bans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."podcast_comments"
    ADD CONSTRAINT "podcast_comments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."podcast_views"
    ADD CONSTRAINT "podcast_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."podcast_views"
    ADD CONSTRAINT "podcast_views_podcast_id_user_id_key" UNIQUE ("podcast_id", "user_id");



ALTER TABLE ONLY "public"."podcast_vote_counts"
    ADD CONSTRAINT "podcast_vote_counts_pkey" PRIMARY KEY ("podcast_id");



ALTER TABLE ONLY "public"."podcast_votes"
    ADD CONSTRAINT "podcast_votes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."podcast_votes"
    ADD CONSTRAINT "podcast_votes_podcast_id_user_id_key" UNIQUE ("podcast_id", "user_id");



ALTER TABLE ONLY "public"."podcasts"
    ADD CONSTRAINT "podcasts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriber_counts"
    ADD CONSTRAINT "subscriber_counts_pkey" PRIMARY KEY ("creator_id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."subscriptions"
    ADD CONSTRAINT "subscriptions_subscriber_id_creator_id_key" UNIQUE ("subscriber_id", "creator_id");



ALTER TABLE ONLY "public"."upload_confirmations"
    ADD CONSTRAINT "upload_confirmations_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_activity_days"
    ADD CONSTRAINT "user_activity_days_pkey" PRIMARY KEY ("user_id", "day");



ALTER TABLE ONLY "public"."user_badges"
    ADD CONSTRAINT "user_badges_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_badges"
    ADD CONSTRAINT "user_badges_user_id_badge_key" UNIQUE ("user_id", "badge");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "public"."verification_events"
    ADD CONSTRAINT "verification_events_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "channel_profiles_handle_lower_key" ON "public"."channel_profiles" USING "btree" ("lower"("handle"));



CREATE INDEX "content_reports_status_idx" ON "public"."content_reports" USING "btree" ("status");



CREATE INDEX "content_reports_target_idx" ON "public"."content_reports" USING "btree" ("target_type", "target_id");



CREATE INDEX "creator_verification_session_idx" ON "public"."creator_verification" USING "btree" ("didit_session_id");



CREATE INDEX "creator_verification_status_idx" ON "public"."creator_verification" USING "btree" ("status");



CREATE INDEX "identity_bans_active_expiry_idx" ON "public"."identity_bans" USING "btree" ("expires_at") WHERE ("lifted_at" IS NULL);



CREATE INDEX "identity_bans_user_idx" ON "public"."identity_bans" USING "btree" ("user_id");



CREATE INDEX "idx_podcast_views_podcast" ON "public"."podcast_views" USING "btree" ("podcast_id");



CREATE INDEX "notifications_unread_idx" ON "public"."notifications" USING "btree" ("user_id") WHERE ("read" = false);



CREATE INDEX "notifications_user_created_idx" ON "public"."notifications" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "podcast_comments_parent_idx" ON "public"."podcast_comments" USING "btree" ("parent_id");



CREATE INDEX "podcast_comments_podcast_created_idx" ON "public"."podcast_comments" USING "btree" ("podcast_id", "created_at" DESC);



CREATE INDEX "podcast_views_user_last_watched_idx" ON "public"."podcast_views" USING "btree" ("user_id", "last_watched_at" DESC);



CREATE UNIQUE INDEX "podcast_views_visitor_unique" ON "public"."podcast_views" USING "btree" ("podcast_id", "visitor_id") WHERE ("visitor_id" IS NOT NULL);



CREATE INDEX "podcast_votes_podcast_id_idx" ON "public"."podcast_votes" USING "btree" ("podcast_id");



CREATE UNIQUE INDEX "podcasts_cloudflare_uid_idx" ON "public"."podcasts" USING "btree" ("cloudflare_uid");



CREATE INDEX "podcasts_user_id_created_at_idx" ON "public"."podcasts" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "subscriptions_creator_idx" ON "public"."subscriptions" USING "btree" ("creator_id");



CREATE INDEX "subscriptions_subscriber_idx" ON "public"."subscriptions" USING "btree" ("subscriber_id", "created_at" DESC);



CREATE INDEX "user_activity_days_day_idx" ON "public"."user_activity_days" USING "btree" ("day");



CREATE INDEX "user_badges_user_id_idx" ON "public"."user_badges" USING "btree" ("user_id");



CREATE INDEX "verification_events_created_at_idx" ON "public"."verification_events" USING "btree" ("created_at");



CREATE INDEX "verification_events_kind_created_at_idx" ON "public"."verification_events" USING "btree" ("kind", "created_at");



CREATE INDEX "verification_events_user_kind_idx" ON "public"."verification_events" USING "btree" ("user_id", "kind");



CREATE OR REPLACE TRIGGER "podcast_comments_depth_check" BEFORE INSERT OR UPDATE ON "public"."podcast_comments" FOR EACH ROW EXECUTE FUNCTION "public"."enforce_comment_depth"();



CREATE OR REPLACE TRIGGER "podcast_comments_notify" AFTER INSERT ON "public"."podcast_comments" FOR EACH ROW EXECUTE FUNCTION "public"."fanout_comment_notifications"();



CREATE OR REPLACE TRIGGER "podcast_views_increment" AFTER INSERT ON "public"."podcast_views" FOR EACH ROW EXECUTE FUNCTION "public"."increment_podcast_views"();



CREATE OR REPLACE TRIGGER "podcast_votes_count_sync" AFTER INSERT OR DELETE OR UPDATE ON "public"."podcast_votes" FOR EACH ROW EXECUTE FUNCTION "public"."sync_podcast_vote_counts"();



CREATE OR REPLACE TRIGGER "subscriptions_count_sync" AFTER INSERT OR DELETE ON "public"."subscriptions" FOR EACH ROW EXECUTE FUNCTION "public"."sync_subscriber_counts"();



CREATE OR REPLACE TRIGGER "update_channel_profiles_updated_at" BEFORE UPDATE ON "public"."channel_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_content_reports_updated_at" BEFORE UPDATE ON "public"."content_reports" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_creator_verification_updated_at" BEFORE UPDATE ON "public"."creator_verification" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_podcast_comments_updated_at" BEFORE UPDATE ON "public"."podcast_comments" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_podcast_votes_updated_at" BEFORE UPDATE ON "public"."podcast_votes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_podcasts_updated_at" BEFORE UPDATE ON "public"."podcasts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "public"."podcast_comments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_podcast_id_fkey" FOREIGN KEY ("podcast_id") REFERENCES "public"."podcasts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."podcast_comments"
    ADD CONSTRAINT "podcast_comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."podcast_comments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."podcast_comments"
    ADD CONSTRAINT "podcast_comments_podcast_id_fkey" FOREIGN KEY ("podcast_id") REFERENCES "public"."podcasts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."podcast_views"
    ADD CONSTRAINT "podcast_views_podcast_id_fkey" FOREIGN KEY ("podcast_id") REFERENCES "public"."podcasts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."podcast_vote_counts"
    ADD CONSTRAINT "podcast_vote_counts_podcast_id_fkey" FOREIGN KEY ("podcast_id") REFERENCES "public"."podcasts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."podcast_votes"
    ADD CONSTRAINT "podcast_votes_podcast_id_fkey" FOREIGN KEY ("podcast_id") REFERENCES "public"."podcasts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."upload_confirmations"
    ADD CONSTRAINT "upload_confirmations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Admins can create bans" ON "public"."banned_users" FOR INSERT TO "authenticated" WITH CHECK ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can delete any comment" ON "public"."podcast_comments" FOR DELETE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can delete any podcast" ON "public"."podcasts" FOR DELETE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can delete reports" ON "public"."content_reports" FOR DELETE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can grant badges" ON "public"."user_badges" FOR INSERT TO "authenticated" WITH CHECK ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read all badges" ON "public"."user_badges" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read all roles" ON "public"."user_roles" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read all subscriber counts" ON "public"."subscriber_counts" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read all verifications" ON "public"."creator_verification" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read all vote counts" ON "public"."podcast_vote_counts" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read identity bans" ON "public"."identity_bans" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can read verification events" ON "public"."verification_events" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can remove badges" ON "public"."user_badges" FOR DELETE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can remove bans" ON "public"."banned_users" FOR DELETE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can update reports" ON "public"."content_reports" FOR UPDATE TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view all comments" ON "public"."podcast_comments" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view all podcasts" ON "public"."podcasts" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view all reports" ON "public"."content_reports" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view bans" ON "public"."banned_users" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins read activity days" ON "public"."user_activity_days" FOR SELECT TO "authenticated" USING ("private"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Anonymous visitors can record their own view" ON "public"."podcast_views" FOR INSERT TO "anon" WITH CHECK ((("user_id" IS NULL) AND ("visitor_id" IS NOT NULL) AND (("length"("visitor_id") >= 8) AND ("length"("visitor_id") <= 64))));



CREATE POLICY "Anyone can read comments on public ready podcasts" ON "public"."podcast_comments" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."podcasts" "p"
  WHERE (("p"."id" = "podcast_comments"."podcast_id") AND ("p"."status" = 'ready'::"text") AND ("p"."visibility" = 'Public'::"text")))));



CREATE POLICY "Anyone can view channel profiles" ON "public"."channel_profiles" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Anyone can view listed ready podcasts" ON "public"."podcasts" FOR SELECT TO "authenticated", "anon" USING ((("status" = 'ready'::"text") AND ("visibility" = ANY (ARRAY['Public'::"text", 'Unlisted'::"text"]))));



CREATE POLICY "Badges readable for existing channels" ON "public"."user_badges" FOR SELECT TO "authenticated", "anon" USING (((EXISTS ( SELECT 1
   FROM "public"."channel_profiles" "cp"
  WHERE ("cp"."user_id" = "user_badges"."user_id"))) OR ("auth"."uid"() = "user_id")));



CREATE POLICY "Subscriber counts readable for existing channels" ON "public"."subscriber_counts" FOR SELECT TO "authenticated", "anon" USING (((EXISTS ( SELECT 1
   FROM "public"."channel_profiles" "cp"
  WHERE ("cp"."user_id" = "subscriber_counts"."creator_id"))) OR ("auth"."uid"() = "creator_id")));



CREATE POLICY "Subscribers can update their own subscription" ON "public"."subscriptions" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "subscriber_id")) WITH CHECK (("auth"."uid"() = "subscriber_id"));



CREATE POLICY "Users can create their own channel profile" ON "public"."channel_profiles" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can create their own comments" ON "public"."podcast_comments" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_id") AND (NOT "private"."is_banned"("auth"."uid"()))));



CREATE POLICY "Users can create their own podcasts" ON "public"."podcasts" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_id") AND (NOT "private"."is_banned"("auth"."uid"()))));



CREATE POLICY "Users can delete their own comments" ON "public"."podcast_comments" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can delete their own notifications" ON "public"."notifications" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can delete their own podcasts" ON "public"."podcasts" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can delete their own vote" ON "public"."podcast_votes" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert their own vote" ON "public"."podcast_votes" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own notifications" ON "public"."notifications" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own roles" ON "public"."user_roles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own verification" ON "public"."creator_verification" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own views" ON "public"."podcast_views" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read their own vote" ON "public"."podcast_votes" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can record their own view" ON "public"."podcast_views" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can refresh their own view timestamp" ON "public"."podcast_views" FOR UPDATE TO "authenticated" USING ((("user_id" IS NOT NULL) AND ("auth"."uid"() = "user_id"))) WITH CHECK ((("user_id" IS NOT NULL) AND ("auth"."uid"() = "user_id")));



CREATE POLICY "Users can submit their own reports" ON "public"."content_reports" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "reporter_id") AND (NOT "private"."is_banned"("auth"."uid"()))));



CREATE POLICY "Users can subscribe" ON "public"."subscriptions" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "subscriber_id"));



CREATE POLICY "Users can unsubscribe" ON "public"."subscriptions" FOR DELETE TO "authenticated" USING (("auth"."uid"() = "subscriber_id"));



CREATE POLICY "Users can update their own channel profile" ON "public"."channel_profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own comments" ON "public"."podcast_comments" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own notifications" ON "public"."notifications" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own podcasts" ON "public"."podcasts" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own vote" ON "public"."podcast_votes" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view their own podcasts" ON "public"."podcasts" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view their own subscriptions" ON "public"."subscriptions" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "subscriber_id"));



CREATE POLICY "Users insert own upload confirmation" ON "public"."upload_confirmations" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own upload confirmation" ON "public"."upload_confirmations" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Vote counts readable for visible podcasts" ON "public"."podcast_vote_counts" FOR SELECT TO "authenticated", "anon" USING ((EXISTS ( SELECT 1
   FROM "public"."podcasts" "p"
  WHERE (("p"."id" = "podcast_vote_counts"."podcast_id") AND ((("p"."status" = 'ready'::"text") AND ("p"."visibility" = ANY (ARRAY['Public'::"text", 'Unlisted'::"text"]))) OR ("p"."user_id" = "auth"."uid"()))))));



ALTER TABLE "public"."banned_users" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."channel_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."content_reports" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."creator_verification" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."didit_webhook_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."identity_bans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."podcast_comments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."podcast_views" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."podcast_vote_counts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."podcast_votes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."podcasts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."subscriber_counts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."upload_confirmations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_activity_days" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_badges" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."verification_events" ENABLE ROW LEVEL SECURITY;




ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";








GRANT USAGE ON SCHEMA "private" TO "authenticated";
GRANT USAGE ON SCHEMA "private" TO "service_role";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";

















































































































































































REVOKE ALL ON FUNCTION "private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "authenticated";
GRANT ALL ON FUNCTION "private"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "service_role";



REVOKE ALL ON FUNCTION "private"."is_banned"("_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."is_banned"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "private"."is_banned"("_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."enforce_comment_depth"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."enforce_comment_depth"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."fanout_comment_notifications"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."fanout_comment_notifications"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."increment_podcast_views"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."increment_podcast_views"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_podcast_vote_counts"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_podcast_vote_counts"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_subscriber_counts"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_subscriber_counts"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_updated_at_column"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";
























GRANT ALL ON TABLE "public"."banned_users" TO "anon";
GRANT ALL ON TABLE "public"."banned_users" TO "authenticated";
GRANT ALL ON TABLE "public"."banned_users" TO "service_role";



GRANT SELECT,INSERT,UPDATE ON TABLE "public"."channel_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."channel_profiles" TO "service_role";
GRANT SELECT ON TABLE "public"."channel_profiles" TO "anon";



GRANT SELECT("user_id") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("user_id") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("display_name") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("display_name") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("handle") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("handle") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("description") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("description") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("link_1") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("link_1") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("link_2") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("link_2") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("updated_at") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("updated_at") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("avatar_url") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("avatar_url") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT SELECT("banner_url") ON TABLE "public"."channel_profiles" TO "anon";
GRANT SELECT("banner_url") ON TABLE "public"."channel_profiles" TO "authenticated";



GRANT ALL ON TABLE "public"."content_reports" TO "anon";
GRANT ALL ON TABLE "public"."content_reports" TO "authenticated";
GRANT ALL ON TABLE "public"."content_reports" TO "service_role";



GRANT ALL ON TABLE "public"."creator_verification" TO "anon";
GRANT ALL ON TABLE "public"."creator_verification" TO "authenticated";
GRANT ALL ON TABLE "public"."creator_verification" TO "service_role";



GRANT ALL ON TABLE "public"."didit_webhook_events" TO "anon";
GRANT ALL ON TABLE "public"."didit_webhook_events" TO "authenticated";
GRANT ALL ON TABLE "public"."didit_webhook_events" TO "service_role";



GRANT ALL ON TABLE "public"."identity_bans" TO "anon";
GRANT ALL ON TABLE "public"."identity_bans" TO "authenticated";
GRANT ALL ON TABLE "public"."identity_bans" TO "service_role";



GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."notifications" TO "anon";
GRANT SELECT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."podcast_comments" TO "anon";
GRANT ALL ON TABLE "public"."podcast_comments" TO "authenticated";
GRANT ALL ON TABLE "public"."podcast_comments" TO "service_role";



GRANT INSERT,REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."podcast_views" TO "anon";
GRANT ALL ON TABLE "public"."podcast_views" TO "authenticated";
GRANT ALL ON TABLE "public"."podcast_views" TO "service_role";



GRANT ALL ON TABLE "public"."podcast_vote_counts" TO "anon";
GRANT ALL ON TABLE "public"."podcast_vote_counts" TO "authenticated";
GRANT ALL ON TABLE "public"."podcast_vote_counts" TO "service_role";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."podcast_votes" TO "anon";
GRANT ALL ON TABLE "public"."podcast_votes" TO "authenticated";
GRANT ALL ON TABLE "public"."podcast_votes" TO "service_role";



GRANT ALL ON TABLE "public"."podcasts" TO "anon";
GRANT ALL ON TABLE "public"."podcasts" TO "authenticated";
GRANT ALL ON TABLE "public"."podcasts" TO "service_role";



GRANT ALL ON TABLE "public"."subscriber_counts" TO "anon";
GRANT ALL ON TABLE "public"."subscriber_counts" TO "authenticated";
GRANT ALL ON TABLE "public"."subscriber_counts" TO "service_role";



GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."upload_confirmations" TO "anon";
GRANT ALL ON TABLE "public"."upload_confirmations" TO "authenticated";
GRANT ALL ON TABLE "public"."upload_confirmations" TO "service_role";



GRANT ALL ON TABLE "public"."user_activity_days" TO "anon";
GRANT ALL ON TABLE "public"."user_activity_days" TO "authenticated";
GRANT ALL ON TABLE "public"."user_activity_days" TO "service_role";



GRANT ALL ON TABLE "public"."user_badges" TO "anon";
GRANT ALL ON TABLE "public"."user_badges" TO "authenticated";
GRANT ALL ON TABLE "public"."user_badges" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "anon";
GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";



GRANT ALL ON TABLE "public"."verification_events" TO "anon";
GRANT ALL ON TABLE "public"."verification_events" TO "authenticated";
GRANT ALL ON TABLE "public"."verification_events" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";
































--
-- Dumped schema changes for auth and storage
--

CREATE POLICY "Owners can delete their channel images" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'channel-images'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Owners can read their channel images" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'channel-images'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Owners can update their channel images" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'channel-images'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text"))) WITH CHECK ((("bucket_id" = 'channel-images'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Owners can upload their channel images" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'channel-images'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Users can delete their own thumbnails" ON "storage"."objects" FOR DELETE TO "authenticated" USING ((("bucket_id" = 'thumbnails'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Users can read their own thumbnails" ON "storage"."objects" FOR SELECT TO "authenticated" USING ((("bucket_id" = 'thumbnails'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Users can update their own thumbnails" ON "storage"."objects" FOR UPDATE TO "authenticated" USING ((("bucket_id" = 'thumbnails'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text"))) WITH CHECK ((("bucket_id" = 'thumbnails'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



CREATE POLICY "Users can upload their own thumbnails" ON "storage"."objects" FOR INSERT TO "authenticated" WITH CHECK ((("bucket_id" = 'thumbnails'::"text") AND (("storage"."foldername"("name"))[1] = ("auth"."uid"())::"text")));



