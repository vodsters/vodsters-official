create schema if not exists "drizzle";

create type "public"."verification_event_kind" as enum ('gate_opened', 'session_started', 'decision_approved', 'decision_rejected', 'decision_needs_review');

create type "public"."verification_status" as enum ('not_started', 'pending', 'approved', 'rejected', 'needs_review', 'expired', 'identity_banned', 'exempt');

create sequence "drizzle"."__drizzle_migrations_id_seq";

drop policy "Anyone can read vote counts" on "public"."podcast_vote_counts";

drop policy "Anyone can read subscriber counts" on "public"."subscriber_counts";

drop policy "Anyone can view badges" on "public"."user_badges";

drop policy "Anyone can view channel profiles" on "public"."channel_profiles";

drop policy "Anyone can read comments on public ready podcasts" on "public"."podcast_comments";

drop policy "Anyone can view listed ready podcasts" on "public"."podcasts";

alter type "public"."notification_type" rename to "notification_type__old_version_to_be_dropped";

create type "public"."notification_type" as enum ('comment', 'reply', 'mention', 'new_video');


  create table "drizzle"."__drizzle_migrations" (
    "id" integer not null default nextval('drizzle.__drizzle_migrations_id_seq'::regclass),
    "hash" text not null,
    "created_at" bigint
      );



  create table "public"."creator_verification" (
    "user_id" uuid not null,
    "status" public.verification_status not null default 'not_started'::public.verification_status,
    "attempts" integer not null default 0,
    "didit_session_id" text,
    "didit_user_uuid" text,
    "session_started_at" timestamp with time zone,
    "last_decision_reason" text,
    "consent_at" timestamp with time zone,
    "consent_version" text,
    "upload_blocked" boolean not null default false,
    "created_at" timestamp with time zone not null default now(),
    "updated_at" timestamp with time zone not null default now()
      );


alter table "public"."creator_verification" enable row level security;


  create table "public"."didit_webhook_events" (
    "id" uuid not null default gen_random_uuid(),
    "event_key" text not null,
    "session_id" text,
    "status" text,
    "environment" text,
    "received_at" timestamp with time zone not null default now()
      );


alter table "public"."didit_webhook_events" enable row level security;


  create table "public"."identity_bans" (
    "id" uuid not null default gen_random_uuid(),
    "user_id" uuid not null,
    "didit_session_id" text,
    "didit_blocklist_entry_id" text,
    "ban_number" integer not null default 1,
    "banned_at" timestamp with time zone not null default now(),
    "expires_at" timestamp with time zone,
    "lifted_at" timestamp with time zone,
    "created_by" uuid,
    "note" text,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."identity_bans" enable row level security;


  create table "public"."upload_confirmations" (
    "user_id" uuid not null,
    "accepted_at" timestamp with time zone not null default now(),
    "text_version" text not null
      );


alter table "public"."upload_confirmations" enable row level security;


  create table "public"."user_activity_days" (
    "user_id" uuid not null,
    "day" date not null default ((now() AT TIME ZONE 'utc'::text))::date
      );


alter table "public"."user_activity_days" enable row level security;


  create table "public"."verification_events" (
    "id" uuid not null default gen_random_uuid(),
    "user_id" uuid not null,
    "kind" public.verification_event_kind not null,
    "created_at" timestamp with time zone not null default now()
      );


alter table "public"."verification_events" enable row level security;

alter table "public"."notifications" alter column type type "public"."notification_type" using type::text::"public"."notification_type";

drop type "public"."notification_type__old_version_to_be_dropped";

alter table "public"."podcasts" add column "discord_announced_at" timestamp with time zone;

alter table "public"."subscriptions" add column "notify" text not null default 'all'::text;

alter sequence "drizzle"."__drizzle_migrations_id_seq" owned by "drizzle"."__drizzle_migrations"."id";

CREATE UNIQUE INDEX __drizzle_migrations_pkey ON drizzle.__drizzle_migrations USING btree (id);

CREATE UNIQUE INDEX creator_verification_pkey ON public.creator_verification USING btree (user_id);

CREATE INDEX creator_verification_session_idx ON public.creator_verification USING btree (didit_session_id);

CREATE INDEX creator_verification_status_idx ON public.creator_verification USING btree (status);

CREATE UNIQUE INDEX didit_webhook_events_event_key_key ON public.didit_webhook_events USING btree (event_key);

CREATE UNIQUE INDEX didit_webhook_events_pkey ON public.didit_webhook_events USING btree (id);

CREATE INDEX identity_bans_active_expiry_idx ON public.identity_bans USING btree (expires_at) WHERE (lifted_at IS NULL);

CREATE UNIQUE INDEX identity_bans_pkey ON public.identity_bans USING btree (id);

CREATE INDEX identity_bans_user_idx ON public.identity_bans USING btree (user_id);

CREATE UNIQUE INDEX upload_confirmations_pkey ON public.upload_confirmations USING btree (user_id);

CREATE INDEX user_activity_days_day_idx ON public.user_activity_days USING btree (day);

CREATE UNIQUE INDEX user_activity_days_pkey ON public.user_activity_days USING btree (user_id, day);

CREATE INDEX verification_events_created_at_idx ON public.verification_events USING btree (created_at);

CREATE INDEX verification_events_kind_created_at_idx ON public.verification_events USING btree (kind, created_at);

CREATE UNIQUE INDEX verification_events_pkey ON public.verification_events USING btree (id);

CREATE INDEX verification_events_user_kind_idx ON public.verification_events USING btree (user_id, kind);

alter table "drizzle"."__drizzle_migrations" add constraint "__drizzle_migrations_pkey" PRIMARY KEY using index "__drizzle_migrations_pkey";

alter table "public"."creator_verification" add constraint "creator_verification_pkey" PRIMARY KEY using index "creator_verification_pkey";

alter table "public"."didit_webhook_events" add constraint "didit_webhook_events_pkey" PRIMARY KEY using index "didit_webhook_events_pkey";

alter table "public"."identity_bans" add constraint "identity_bans_pkey" PRIMARY KEY using index "identity_bans_pkey";

alter table "public"."upload_confirmations" add constraint "upload_confirmations_pkey" PRIMARY KEY using index "upload_confirmations_pkey";

alter table "public"."user_activity_days" add constraint "user_activity_days_pkey" PRIMARY KEY using index "user_activity_days_pkey";

alter table "public"."verification_events" add constraint "verification_events_pkey" PRIMARY KEY using index "verification_events_pkey";

alter table "public"."didit_webhook_events" add constraint "didit_webhook_events_event_key_key" UNIQUE using index "didit_webhook_events_event_key_key";

alter table "public"."subscriptions" add constraint "subscriptions_notify_check" CHECK ((notify = ANY (ARRAY['all'::text, 'none'::text]))) not valid;

alter table "public"."subscriptions" validate constraint "subscriptions_notify_check";

alter table "public"."upload_confirmations" add constraint "upload_confirmations_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE not valid;

alter table "public"."upload_confirmations" validate constraint "upload_confirmations_user_id_fkey";

grant insert on table "public"."banned_users" to "sandbox_exec";

grant select on table "public"."banned_users" to "sandbox_exec";

grant insert on table "public"."channel_profiles" to "sandbox_exec";

grant select on table "public"."channel_profiles" to "sandbox_exec";

grant insert on table "public"."content_reports" to "sandbox_exec";

grant select on table "public"."content_reports" to "sandbox_exec";

grant delete on table "public"."creator_verification" to "anon";

grant insert on table "public"."creator_verification" to "anon";

grant references on table "public"."creator_verification" to "anon";

grant select on table "public"."creator_verification" to "anon";

grant trigger on table "public"."creator_verification" to "anon";

grant truncate on table "public"."creator_verification" to "anon";

grant update on table "public"."creator_verification" to "anon";

grant delete on table "public"."creator_verification" to "authenticated";

grant insert on table "public"."creator_verification" to "authenticated";

grant references on table "public"."creator_verification" to "authenticated";

grant select on table "public"."creator_verification" to "authenticated";

grant trigger on table "public"."creator_verification" to "authenticated";

grant truncate on table "public"."creator_verification" to "authenticated";

grant update on table "public"."creator_verification" to "authenticated";

grant insert on table "public"."creator_verification" to "sandbox_exec";

grant select on table "public"."creator_verification" to "sandbox_exec";

grant delete on table "public"."creator_verification" to "service_role";

grant insert on table "public"."creator_verification" to "service_role";

grant references on table "public"."creator_verification" to "service_role";

grant select on table "public"."creator_verification" to "service_role";

grant trigger on table "public"."creator_verification" to "service_role";

grant truncate on table "public"."creator_verification" to "service_role";

grant update on table "public"."creator_verification" to "service_role";

grant delete on table "public"."didit_webhook_events" to "anon";

grant insert on table "public"."didit_webhook_events" to "anon";

grant references on table "public"."didit_webhook_events" to "anon";

grant select on table "public"."didit_webhook_events" to "anon";

grant trigger on table "public"."didit_webhook_events" to "anon";

grant truncate on table "public"."didit_webhook_events" to "anon";

grant update on table "public"."didit_webhook_events" to "anon";

grant delete on table "public"."didit_webhook_events" to "authenticated";

grant insert on table "public"."didit_webhook_events" to "authenticated";

grant references on table "public"."didit_webhook_events" to "authenticated";

grant select on table "public"."didit_webhook_events" to "authenticated";

grant trigger on table "public"."didit_webhook_events" to "authenticated";

grant truncate on table "public"."didit_webhook_events" to "authenticated";

grant update on table "public"."didit_webhook_events" to "authenticated";

grant insert on table "public"."didit_webhook_events" to "sandbox_exec";

grant select on table "public"."didit_webhook_events" to "sandbox_exec";

grant delete on table "public"."didit_webhook_events" to "service_role";

grant insert on table "public"."didit_webhook_events" to "service_role";

grant references on table "public"."didit_webhook_events" to "service_role";

grant select on table "public"."didit_webhook_events" to "service_role";

grant trigger on table "public"."didit_webhook_events" to "service_role";

grant truncate on table "public"."didit_webhook_events" to "service_role";

grant update on table "public"."didit_webhook_events" to "service_role";

grant delete on table "public"."identity_bans" to "anon";

grant insert on table "public"."identity_bans" to "anon";

grant references on table "public"."identity_bans" to "anon";

grant select on table "public"."identity_bans" to "anon";

grant trigger on table "public"."identity_bans" to "anon";

grant truncate on table "public"."identity_bans" to "anon";

grant update on table "public"."identity_bans" to "anon";

grant delete on table "public"."identity_bans" to "authenticated";

grant insert on table "public"."identity_bans" to "authenticated";

grant references on table "public"."identity_bans" to "authenticated";

grant select on table "public"."identity_bans" to "authenticated";

grant trigger on table "public"."identity_bans" to "authenticated";

grant truncate on table "public"."identity_bans" to "authenticated";

grant update on table "public"."identity_bans" to "authenticated";

grant insert on table "public"."identity_bans" to "sandbox_exec";

grant select on table "public"."identity_bans" to "sandbox_exec";

grant delete on table "public"."identity_bans" to "service_role";

grant insert on table "public"."identity_bans" to "service_role";

grant references on table "public"."identity_bans" to "service_role";

grant select on table "public"."identity_bans" to "service_role";

grant trigger on table "public"."identity_bans" to "service_role";

grant truncate on table "public"."identity_bans" to "service_role";

grant update on table "public"."identity_bans" to "service_role";

grant insert on table "public"."notifications" to "sandbox_exec";

grant select on table "public"."notifications" to "sandbox_exec";

grant insert on table "public"."podcast_comments" to "sandbox_exec";

grant select on table "public"."podcast_comments" to "sandbox_exec";

grant insert on table "public"."podcast_views" to "sandbox_exec";

grant select on table "public"."podcast_views" to "sandbox_exec";

grant insert on table "public"."podcast_vote_counts" to "sandbox_exec";

grant select on table "public"."podcast_vote_counts" to "sandbox_exec";

grant insert on table "public"."podcast_votes" to "sandbox_exec";

grant select on table "public"."podcast_votes" to "sandbox_exec";

grant insert on table "public"."podcasts" to "sandbox_exec";

grant select on table "public"."podcasts" to "sandbox_exec";

grant insert on table "public"."subscriber_counts" to "sandbox_exec";

grant select on table "public"."subscriber_counts" to "sandbox_exec";

grant insert on table "public"."subscriptions" to "sandbox_exec";

grant select on table "public"."subscriptions" to "sandbox_exec";

grant delete on table "public"."upload_confirmations" to "anon";

grant insert on table "public"."upload_confirmations" to "anon";

grant references on table "public"."upload_confirmations" to "anon";

grant select on table "public"."upload_confirmations" to "anon";

grant trigger on table "public"."upload_confirmations" to "anon";

grant truncate on table "public"."upload_confirmations" to "anon";

grant update on table "public"."upload_confirmations" to "anon";

grant delete on table "public"."upload_confirmations" to "authenticated";

grant insert on table "public"."upload_confirmations" to "authenticated";

grant references on table "public"."upload_confirmations" to "authenticated";

grant select on table "public"."upload_confirmations" to "authenticated";

grant trigger on table "public"."upload_confirmations" to "authenticated";

grant truncate on table "public"."upload_confirmations" to "authenticated";

grant update on table "public"."upload_confirmations" to "authenticated";

grant insert on table "public"."upload_confirmations" to "sandbox_exec";

grant select on table "public"."upload_confirmations" to "sandbox_exec";

grant delete on table "public"."upload_confirmations" to "service_role";

grant insert on table "public"."upload_confirmations" to "service_role";

grant references on table "public"."upload_confirmations" to "service_role";

grant select on table "public"."upload_confirmations" to "service_role";

grant trigger on table "public"."upload_confirmations" to "service_role";

grant truncate on table "public"."upload_confirmations" to "service_role";

grant update on table "public"."upload_confirmations" to "service_role";

grant delete on table "public"."user_activity_days" to "anon";

grant insert on table "public"."user_activity_days" to "anon";

grant references on table "public"."user_activity_days" to "anon";

grant select on table "public"."user_activity_days" to "anon";

grant trigger on table "public"."user_activity_days" to "anon";

grant truncate on table "public"."user_activity_days" to "anon";

grant update on table "public"."user_activity_days" to "anon";

grant delete on table "public"."user_activity_days" to "authenticated";

grant insert on table "public"."user_activity_days" to "authenticated";

grant references on table "public"."user_activity_days" to "authenticated";

grant select on table "public"."user_activity_days" to "authenticated";

grant trigger on table "public"."user_activity_days" to "authenticated";

grant truncate on table "public"."user_activity_days" to "authenticated";

grant update on table "public"."user_activity_days" to "authenticated";

grant insert on table "public"."user_activity_days" to "sandbox_exec";

grant select on table "public"."user_activity_days" to "sandbox_exec";

grant delete on table "public"."user_activity_days" to "service_role";

grant insert on table "public"."user_activity_days" to "service_role";

grant references on table "public"."user_activity_days" to "service_role";

grant select on table "public"."user_activity_days" to "service_role";

grant trigger on table "public"."user_activity_days" to "service_role";

grant truncate on table "public"."user_activity_days" to "service_role";

grant update on table "public"."user_activity_days" to "service_role";

grant insert on table "public"."user_badges" to "sandbox_exec";

grant select on table "public"."user_badges" to "sandbox_exec";

grant insert on table "public"."user_roles" to "sandbox_exec";

grant select on table "public"."user_roles" to "sandbox_exec";

grant delete on table "public"."verification_events" to "anon";

grant insert on table "public"."verification_events" to "anon";

grant references on table "public"."verification_events" to "anon";

grant select on table "public"."verification_events" to "anon";

grant trigger on table "public"."verification_events" to "anon";

grant truncate on table "public"."verification_events" to "anon";

grant update on table "public"."verification_events" to "anon";

grant delete on table "public"."verification_events" to "authenticated";

grant insert on table "public"."verification_events" to "authenticated";

grant references on table "public"."verification_events" to "authenticated";

grant select on table "public"."verification_events" to "authenticated";

grant trigger on table "public"."verification_events" to "authenticated";

grant truncate on table "public"."verification_events" to "authenticated";

grant update on table "public"."verification_events" to "authenticated";

grant insert on table "public"."verification_events" to "sandbox_exec";

grant select on table "public"."verification_events" to "sandbox_exec";

grant delete on table "public"."verification_events" to "service_role";

grant insert on table "public"."verification_events" to "service_role";

grant references on table "public"."verification_events" to "service_role";

grant select on table "public"."verification_events" to "service_role";

grant trigger on table "public"."verification_events" to "service_role";

grant truncate on table "public"."verification_events" to "service_role";

grant update on table "public"."verification_events" to "service_role";


  create policy "Admins can read all verifications"
  on "public"."creator_verification"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Users can read their own verification"
  on "public"."creator_verification"
  as permissive
  for select
  to authenticated
using ((auth.uid() = user_id));



  create policy "Admins can read identity bans"
  on "public"."identity_bans"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Admins can read all vote counts"
  on "public"."podcast_vote_counts"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Vote counts readable for visible podcasts"
  on "public"."podcast_vote_counts"
  as permissive
  for select
  to authenticated, anon
using ((EXISTS ( SELECT 1
   FROM public.podcasts p
  WHERE ((p.id = podcast_vote_counts.podcast_id) AND (((p.status = 'ready'::text) AND (p.visibility = ANY (ARRAY['Public'::text, 'Unlisted'::text]))) OR (p.user_id = auth.uid()))))));



  create policy "Admins can read all subscriber counts"
  on "public"."subscriber_counts"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Subscriber counts readable for existing channels"
  on "public"."subscriber_counts"
  as permissive
  for select
  to authenticated, anon
using (((EXISTS ( SELECT 1
   FROM public.channel_profiles cp
  WHERE (cp.user_id = subscriber_counts.creator_id))) OR (auth.uid() = creator_id)));



  create policy "Subscribers can update their own subscription"
  on "public"."subscriptions"
  as permissive
  for update
  to authenticated
using ((auth.uid() = subscriber_id))
with check ((auth.uid() = subscriber_id));



  create policy "Users insert own upload confirmation"
  on "public"."upload_confirmations"
  as permissive
  for insert
  to authenticated
with check ((auth.uid() = user_id));



  create policy "Users read own upload confirmation"
  on "public"."upload_confirmations"
  as permissive
  for select
  to authenticated
using ((auth.uid() = user_id));



  create policy "Admins read activity days"
  on "public"."user_activity_days"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Admins can read all badges"
  on "public"."user_badges"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Badges readable for existing channels"
  on "public"."user_badges"
  as permissive
  for select
  to authenticated, anon
using (((EXISTS ( SELECT 1
   FROM public.channel_profiles cp
  WHERE (cp.user_id = user_badges.user_id))) OR (auth.uid() = user_id)));



  create policy "Admins can read verification events"
  on "public"."verification_events"
  as permissive
  for select
  to authenticated
using (private.has_role(auth.uid(), 'admin'::public.app_role));



  create policy "Anyone can view channel profiles"
  on "public"."channel_profiles"
  as permissive
  for select
  to authenticated, anon
using (true);



  create policy "Anyone can read comments on public ready podcasts"
  on "public"."podcast_comments"
  as permissive
  for select
  to authenticated, anon
using ((EXISTS ( SELECT 1
   FROM public.podcasts p
  WHERE ((p.id = podcast_comments.podcast_id) AND (p.status = 'ready'::text) AND (p.visibility = 'Public'::text)))));



  create policy "Anyone can view listed ready podcasts"
  on "public"."podcasts"
  as permissive
  for select
  to authenticated, anon
using (((status = 'ready'::text) AND (visibility = ANY (ARRAY['Public'::text, 'Unlisted'::text]))));


CREATE TRIGGER update_creator_verification_updated_at BEFORE UPDATE ON public.creator_verification FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


