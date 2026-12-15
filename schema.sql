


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


CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "private"."caller_ip_hash"() RETURNS "text"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  h json := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  ip text := coalesce(nullif(h->>'cf-connecting-ip', ''),
                      nullif(btrim(split_part(coalesce(h->>'x-forwarded-for', ''), ',', 1)), ''),
                      nullif(h->>'x-real-ip', ''),
                      'unknown');
begin
  return encode(extensions.digest(ip || coalesce((select value from private.secrets where key = 'ip_salt'), ''), 'sha256'), 'hex');
end $$;


ALTER FUNCTION "private"."caller_ip_hash"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."tell_ewan"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_kind text; v_title text; v_body text; v_url text; v_secret text; v_n integer;
begin
  if tg_table_name = 'sponsor_requests' then
    v_kind := 'sponsor';
    v_url := 'admin/#sponsors';
    if tg_op = 'INSERT' then
      if new.kind = 'buy' then return new; end if; -- a ticket being bought: told once it's paid
      v_title := 'Ticket gratuit demandé : ' || new.spot_label;
      v_body := new.name || coalesce(' : ' || new.message, '');
    elsif new.status = 'paid' then
      v_title := 'Ticket acheté : ' || new.spot_label;
      v_body := new.name || ', ' || coalesce(to_char(new.amount_cents / 100.0, 'FM999G990'), '?') || ' €' || coalesce(' : ' || new.message, '');
    elsif new.status = 'conflict' then
      v_title := 'À rembourser : ' || new.spot_label;
      v_body := new.name || ' a payé un ticket que quelqu''un venait de prendre.';
    else
      return new;
    end if;
  elsif tg_table_name = 'gifts' then
    v_kind := 'gift';
    v_title := 'Un coup de pouce de ' || to_char(new.amount_cents / 100.0, 'FM999G990') || ' €';
    v_body := coalesce(new.name, 'Quelqu''un') || coalesce(' : ' || new.message, '');
    v_url := 'admin/#sponsors';
  elsif tg_table_name = 'messages' then
    v_kind := 'message';
    select d.day_number into v_n from public.days d where d.id = new.day_id;
    v_title := 'Un mot de ' || new.author || coalesce(' (jour ' || v_n || ')', '');
    v_body := new.body;
    v_url := 'admin/#messages';
  elsif tg_table_name = 'questions' then
    v_kind := 'question';
    v_title := 'Une question de ' || new.author;
    v_body := new.body;
    v_url := 'admin/#questions';
  elsif tg_table_name = 'push_subs' then
    v_kind := 'follower';
    select count(*) into v_n from public.push_subs;
    v_title := 'Un nouvel abonné';
    v_body := v_n || case when v_n > 1 then ' téléphones suivent' else ' téléphone suit' end || ' tes étapes.';
    v_url := 'admin/';
  else
    return new;
  end if;
  -- nobody to tell
  if not exists (select 1 from public.admin_push a where v_kind = any (a.kinds)) then return new; end if;
  select s.value into v_secret from private.secrets s where s.key = 'admin_push_secret';
  if v_secret is null then return new; end if;
  perform net.http_post(
    url := 'http://kong:8000/functions/v1/push',
    body := jsonb_build_object('action', 'ewan', 'kind', v_kind, 'title', left(v_title, 80), 'body', left(coalesce(v_body, ''), 160), 'url', v_url),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    timeout_milliseconds := 8000
  );
  return new;
exception when others then
  return new; -- a notification never stops what the visitor sent
end $$;


ALTER FUNCTION "private"."tell_ewan"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin new.updated_at = now(); return new; end $$;


ALTER FUNCTION "private"."touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_set_stripe_key"("p_key" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare v text := btrim(coalesce(p_key, ''));
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if v = '' then delete from private.secrets where key = 'stripe_key'; return null; end if;
  if v !~ '^(rk|sk)_(live|test)_[A-Za-z0-9]{20,250}$' then raise exception 'bad_key'; end if;
  insert into private.secrets (key, value) values ('stripe_key', v)
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return left(v, 8) || '…' || right(v, 4);
end $_$;


ALTER FUNCTION "public"."admin_set_stripe_key"("p_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_storage_usage"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'bytes', coalesce((select sum((o.metadata->>'size')::bigint) from storage.objects o where o.bucket_id = 'media'), 0),
    'files', (select count(*) from storage.objects o where o.bucket_id = 'media'));
end $$;


ALTER FUNCTION "public"."admin_storage_usage"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_stripe_key_hint"() RETURNS "text"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return (select left(s.value, 8) || '…' || right(s.value, 4) from private.secrets s where s.key = 'stripe_key');
end $$;


ALTER FUNCTION "public"."admin_stripe_key_hint"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."admin_tracking_config"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'owntracks_password', (select value from private.secrets where key = 'owntracks_password'));
end $$;


ALTER FUNCTION "public"."admin_tracking_config"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_hash text := private.caller_ip_hash();
  v_author text := btrim(regexp_replace(coalesce(p_author, ''), '\s+', ' ', 'g'));
  v_body text := btrim(coalesce(p_body, ''));
  v_id uuid;
begin
  if char_length(v_author) < 1 or char_length(v_author) > 40 then raise exception 'bad_author'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 400 then raise exception 'bad_body'; end if;
  if (select count(*) from regexp_matches(v_body, 'https?://', 'g')) > 1 then raise exception 'too_many_links'; end if;
  if (select count(*) from public.questions q
      where (q.ip_hash = v_hash or q.device_id = p_device) and q.created_at > now() - interval '10 minutes') >= 4 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.questions q where q.ip_hash = v_hash and q.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into public.questions (author, body, device_id, ip_hash) values (v_author, v_body, p_device, v_hash)
  returning id into v_id;
  return v_id;
end $$;


ALTER FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_message_counts"() RETURNS TABLE("day_id" "uuid", "total" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select m.day_id, count(*)::int from public.messages m
  join public.days d on d.id = m.day_id and d.published
  where not m.hidden group by m.day_id;
$$;


ALTER FUNCTION "public"."get_message_counts"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_reactions"("p_device" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("day_id" "uuid", "emoji_key" "text", "total" integer, "mine" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select r.day_id, r.emoji, count(*)::int, coalesce(bool_or(r.device_id = p_device), false)
  from public.reactions r
  join public.days d on d.id = r.day_id and d.published
  group by r.day_id, r.emoji;
$$;


ALTER FUNCTION "public"."get_reactions"("p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;


ALTER FUNCTION "public"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") RETURNS TABLE("id" "uuid", "day_id" "uuid", "author" "text", "body" "text", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
#variable_conflict use_column
declare
  v_hash text := private.caller_ip_hash();
  v_author text := btrim(regexp_replace(coalesce(p_author, ''), '\s+', ' ', 'g'));
  v_body text := btrim(coalesce(p_body, ''));
begin
  if p_day is not null and not exists (select 1 from public.days d where d.id = p_day and d.published) then
    raise exception 'unknown_day';
  end if;
  if char_length(v_author) < 1 or char_length(v_author) > 40 then raise exception 'bad_author'; end if;
  if char_length(v_body) < 1 or char_length(v_body) > 800 then raise exception 'bad_body'; end if;
  if (select count(*) from regexp_matches(v_body, 'https?://', 'g')) > 2 then raise exception 'too_many_links'; end if;
  if (select count(*) from public.messages m
      where (m.ip_hash = v_hash or m.device_id = p_device) and m.created_at > now() - interval '10 minutes') >= 6 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.messages m where m.ip_hash = v_hash and m.created_at > now() - interval '1 day') >= 60 then
    raise exception 'rate_limited';
  end if;
  return query
    insert into public.messages as m (day_id, author, body, device_id, ip_hash)
    values (p_day, v_author, v_body, p_device, v_hash)
    returning m.id, m.day_id, m.author, m.body, m.created_at;
end $$;


ALTER FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."push_stats"() RETURNS TABLE("phones" integer, "last_sent" timestamp with time zone, "last_phones" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  return query select (select count(*)::int from public.push_subs),
    (select max(p.sent_at) from public.push_sent p),
    (select p.phones from public.push_sent p order by p.sent_at desc limit 1);
end $$;


ALTER FUNCTION "public"."push_stats"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_hash text := private.caller_ip_hash();
begin
  if (select count(*) from public.push_subs s where s.ip_hash = v_hash and s.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'rate_limited';
  end if;
  insert into public.push_subs (endpoint, p256dh, auth, lang, device_id, ip_hash)
  values (p_endpoint, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'fr' end, p_device, v_hash)
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang, device_id = excluded.device_id, fails = 0;
end $$;


ALTER FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;


ALTER FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_hash text := private.caller_ip_hash();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_offer text := nullif(btrim(regexp_replace(coalesce(p_offer, ''), '\s+', ' ', 'g')), '');
  v_label text := btrim(coalesce(p_label, ''));
  v_id uuid;
begin
  if coalesce(p_spot, '') !~ '^[a-z0-9-]{1,80}$' then raise exception 'bad_spot'; end if;
  if char_length(v_label) < 1 or char_length(v_label) > 120 then raise exception 'bad_label'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then raise exception 'bad_name'; end if;
  if char_length(v_contact) < 1 or char_length(v_contact) > 120 then raise exception 'bad_contact'; end if;
  if v_msg is not null and char_length(v_msg) > 400 then raise exception 'bad_message'; end if;
  if v_link is not null and char_length(v_link) > 200 then raise exception 'bad_link'; end if;
  if v_offer is not null and char_length(v_offer) > 60 then raise exception 'bad_offer'; end if;
  if (select count(*) from regexp_matches(coalesce(v_msg, '') || ' ' || v_contact || ' ' || coalesce(v_offer, ''), 'https?://', 'g')) > 1 then raise exception 'too_many_links'; end if;
  if (select count(*) from public.sponsor_requests r
      where (r.ip_hash = v_hash or r.device_id = p_device) and r.created_at > now() - interval '10 minutes') >= 4 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.sponsor_requests r where r.ip_hash = v_hash and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;
  insert into public.sponsor_requests (spot_id, spot_label, name, contact, link, offer, message, lang, device_id, ip_hash)
  values (p_spot, v_label, v_name, v_contact, v_link, v_offer, v_msg, case when p_lang = 'en' then 'en' else 'fr' end, p_device, v_hash)
  returning id into v_id;
  return v_id;
end $_$;


ALTER FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_hash text := private.caller_ip_hash();
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_link text := nullif(btrim(coalesce(p_link, '')), '');
  v_label text := btrim(coalesce(p_label, ''));
  v_id uuid;
begin
  if coalesce(p_spot, '') !~ '^(km-[0-9]{1,4}|col-[a-z0-9-]{1,70}|section-[0-9]{2}|depart|arrivee)$' then raise exception 'bad_spot'; end if;
  if char_length(v_label) < 1 or char_length(v_label) > 120 then raise exception 'bad_label'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then raise exception 'bad_name'; end if;
  if char_length(v_contact) < 1 or char_length(v_contact) > 120 then raise exception 'bad_contact'; end if;
  if v_msg is not null and char_length(v_msg) > 400 then raise exception 'bad_message'; end if;
  if v_link is not null and char_length(v_link) > 200 then raise exception 'bad_link'; end if;
  if p_amount_cents is null or p_amount_cents < 100 or p_amount_cents > 1000000 then raise exception 'bad_amount'; end if;
  if (select count(*) from regexp_matches(coalesce(v_msg, '') || ' ' || v_contact, 'https?://', 'g')) > 1 then raise exception 'too_many_links'; end if;
  if (select count(*) from public.sponsor_requests r
      where (r.ip_hash = v_hash or r.device_id = p_device) and r.created_at > now() - interval '10 minutes') >= 4 then
    raise exception 'rate_limited';
  end if;
  if (select count(*) from public.sponsor_requests r where r.ip_hash = v_hash and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'rate_limited';
  end if;
  if exists (select 1 from public.sponsor_spots s where s.spot_id = p_spot) then raise exception 'spot_taken'; end if;
  if exists (select 1 from public.sponsor_requests r where r.spot_id = p_spot and r.status = 'pending' and r.checkout_id is not null
             and r.hold_until > now() and r.device_id is distinct from p_device) then
    raise exception 'spot_held';
  end if;
  insert into public.sponsor_requests (spot_id, spot_label, name, contact, link, message, lang, kind, status, amount_cents, currency, hold_until, device_id, ip_hash)
  values (p_spot, v_label, v_name, v_contact, v_link, v_msg, case when p_lang = 'en' then 'en' else 'fr' end, 'buy', 'pending',
          p_amount_cents, 'eur', now() + interval '35 minutes', p_device, v_hash)
  returning id into v_id;
  return v_id;
end $_$;


ALTER FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_add_admin"("p_user" "uuid") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ insert into public.admins(user_id) values (p_user) on conflict do nothing; $$;


ALTER FUNCTION "public"."svc_add_admin"("p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_get_secret"("p_key" "text") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ select value from private.secrets where key = p_key; $$;


ALTER FUNCTION "public"."svc_get_secret"("p_key" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_init_secret"("p_key" "text", "p_value" "text") RETURNS "text"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  insert into private.secrets (key, value) values (p_key, p_value) on conflict (key) do nothing;
  return (select s.value from private.secrets s where s.key = p_key);
end $$;


ALTER FUNCTION "public"."svc_init_secret"("p_key" "text", "p_value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_set_secret"("p_key" "text", "p_value" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  insert into private.secrets(key, value) values (p_key, p_value)
  on conflict (key) do update set value = excluded.value, updated_at = now();
$$;


ALTER FUNCTION "public"."svc_set_secret"("p_key" "text", "p_value" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_trail_build"("p_run" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  v_run uuid := p_run;
  v_k0 float8;
  v_total float8;
  v_parts jsonb;
  v_legs jsonb;
  v_places jsonb;
  v_gaps jsonb;
  v_version text;
begin
  if v_run is null then
    select run_id into v_run from private.trail_tracks order by created_at desc, id desc limit 1;
  end if;
  if v_run is null then raise exception 'no trail data ingested'; end if;

  select coalesce(substring(file from '(\d{4}_\d{2})'), '') into v_version
  from private.trail_tracks where run_id = v_run and file like 'tracks:%' limit 1;
  v_version := replace(v_version, '_', '-');

  -- South Island tracks, oriented south-bound, with official SOBO km range
  create temp table _tr on commit drop as
  select t.id, t.name,
         (regexp_match(t.descr, '([0-9.]+)\s*km to ([0-9.]+)\s*km'))[1]::float8 as a,
         (regexp_match(t.descr, '([0-9.]+)\s*km to ([0-9.]+)\s*km'))[2]::float8 as b,
         t.geom
  from private.trail_tracks t
  where t.run_id = v_run and t.file like 'tracks:%'
    and extensions.st_x(extensions.st_centroid(t.geom)) < 174.5
    and extensions.st_y(extensions.st_centroid(t.geom)) < -40.5
    and t.descr ~ '[0-9.]+\s*km to [0-9.]+\s*km';

  -- orientation check against the official km markers (numbered from Bluff = 0)
  create temp table _km on commit drop as
    select p.name::int as km, p.geom from private.trail_points p
    where p.run_id = v_run and p.file like 'km:%SOBO%' and p.name ~ '^\d+$';
  create index on _km using gist (geom);
  update _tr set geom = extensions.st_reverse(geom)
  where (select k.km from _km k order by k.geom operator(extensions.<->) extensions.st_startpoint(_tr.geom) limit 1)
      < (select k.km from _km k order by k.geom operator(extensions.<->) extensions.st_endpoint(_tr.geom) limit 1);

  select min(a) into v_k0 from _tr;
  select max(b) - min(a) into v_total from _tr;

  -- vertices with interpolated km (relative to Ship Cove)
  create temp table _v on commit drop as
  with pts as (
    select tr.id, tr.name, tr.a, tr.b, (dp).path[1] as i, (dp).geom as g
    from _tr tr, lateral extensions.st_dumppoints(tr.geom) dp
  ), seg as (
    select pts.*, coalesce(extensions.st_distance(g::extensions.geography,
             (lag(g) over (partition by id order by i))::extensions.geography), 0) as d
    from pts
  ), cum as (
    select seg.*, sum(d) over (partition by id order by i) as cd, sum(d) over (partition by id) as td from seg
  )
  select id, name, a, b, i, extensions.st_x(g) as x, extensions.st_y(g) as y,
         (a - v_k0) + case when td > 0 then cd / td else 0 end * (b - a) as km
  from cum;

  -- split into continuous parts (new part when consecutive tracks are > 150 m apart)
  create temp table _o on commit drop as
  with ordered as (
    select id, name, a, b, geom, row_number() over (order by a, b) as rn from _tr
  ), gaps as (
    select o.*, coalesce(extensions.st_distance(extensions.st_startpoint(o.geom)::extensions.geography,
             extensions.st_endpoint(lag(o.geom) over (order by rn))::extensions.geography), 0) as jump
    from ordered o
  )
  select id, name, a, b, rn, jump, sum(case when jump > 150 then 1 else 0 end) over (order by rn) as part from gaps;

  select jsonb_agg(p.coords order by p.part) into v_parts
  from (
    select o.part, jsonb_agg(jsonb_build_array(round(v.x::numeric, 5), round(v.y::numeric, 5), round(v.km::numeric, 3))
                             order by o.rn, v.i) as coords
    from _o o join _v v on v.id = o.id
    group by o.part
  ) p;

  select jsonb_agg(jsonb_build_object('n', btrim(regexp_replace(name, '\s+', ' ', 'g')),
                                      'k0', round((a - v_k0)::numeric, 1), 'k1', round((b - v_k0)::numeric, 1)) order by rn)
  into v_legs from _o;

  select coalesce(jsonb_agg(jsonb_build_object('km', round((a - v_k0)::numeric, 1), 'm', round(jump::numeric)) order by rn), '[]'::jsonb)
  into v_gaps from _o where jump > 150;

  -- key places (official SOBO km) → coordinates on the route (ties resolved towards the earlier track)
  with places(name, sobo) as (values
    ('Ship Cove · Meretoto', 1739.0), ('Anakiwa', 1808.6), ('Havelock', 1830.0), ('Pelorus Bridge', 1850.2),
    ('St Arnaud', 1991.2), ('Waiau Pass', 2043.5), ('Boyle Village', 2121.2), ('Arthur''s Pass (Klondyke Corner)', 2233.8),
    ('Lake Coleridge · Rakaia', 2298.3), ('Rangitata', 2367.8), ('Lake Tekapo', 2441.7), ('Twizel', 2500.4),
    ('Lake Ohau', 2523.8), ('Lake Hāwea', 2607.9), ('Wānaka', 2641.8), ('Arrowtown', 2704.1),
    ('Queenstown', 2733.8), ('Mavora Lakes', 2784.8), ('Riverton · Aparima', 3004.5),
    ('Invercargill', 3037.2), ('Bluff · Stirling Point', 3073.2)
  ), pk as (
    select p.name, p.sobo - v_k0 as km from places p where p.sobo between v_k0 and v_k0 + v_total + 0.01
  )
  select jsonb_agg(jsonb_build_object('n', pk.name, 'km', round(pk.km::numeric, 1),
           'c', (select jsonb_build_array(round(v.x::numeric, 5), round(v.y::numeric, 5))
                 from _v v order by round(abs(v.km - pk.km)::numeric, 3), v.a, v.i desc limit 1)) order by pk.km)
  into v_places from pk;

  update public.settings set trail_total_km = round(v_total::numeric, 1), trail_version = v_version, trail_updated_at = now() where id = 1;

  return jsonb_build_object(
    'route', jsonb_build_object(
      'v', v_version,
      'source', 'Te Araroa Trust · teararoa.org.nz · CC BY 4.0',
      'sobo_offset', v_k0,
      'total_km', round(v_total::numeric, 1),
      'parts', v_parts,
      'legs', v_legs,
      'gaps', v_gaps,
      'places', v_places),
    'km', null,
    'meta', jsonb_build_object('run', v_run, 'version', v_version, 'tracks', (select count(*) from _tr),
                               'vertices', (select count(*) from _v), 'parts', jsonb_array_length(v_parts),
                               'total_km', v_total, 'k0', v_k0, 'gaps', v_gaps));
end $_$;


ALTER FUNCTION "public"."svc_trail_build"("p_run" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."svc_trail_ingest"("p_run" "uuid", "p_file" "text", "p_tracks" "jsonb", "p_points" "jsonb") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  insert into private.trail_tracks (run_id, file, trk, seg, name, descr, kind, geom)
  select p_run, p_file, (t->>'trk')::int, (t->>'seg')::int, t->>'name', t->>'desc', t->>'type',
         extensions.st_setsrid(
           extensions.st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', t->'c')::text), 4326)
  from jsonb_array_elements(coalesce(p_tracks, '[]'::jsonb)) t
  where jsonb_array_length(t->'c') >= 2;

  insert into private.trail_points (run_id, file, name, descr, sym, kind, geom)
  select p_run, p_file, p->>'name', p->>'desc', p->>'sym', p->>'type',
         extensions.st_setsrid(extensions.st_makepoint((p->>'lon')::float8, (p->>'lat')::float8,
                                                       coalesce((p->>'ele')::float8, 0)), 4326)
  from jsonb_array_elements(coalesce(p_points, '[]'::jsonb)) p;

  return jsonb_build_object(
    'tracks', (select count(*) from private.trail_tracks where run_id = p_run),
    'points', (select count(*) from private.trail_points where run_id = p_run));
end $$;


ALTER FUNCTION "public"."svc_trail_ingest"("p_run" "uuid", "p_file" "text", "p_tracks" "jsonb", "p_points" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") RETURNS TABLE("emoji_key" "text", "total" integer, "mine" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_hash text := private.caller_ip_hash();
begin
  if p_device is null then raise exception 'no_device'; end if;
  if p_emoji not in ('heart','clap','fire','wow') then raise exception 'bad_emoji'; end if;
  if not exists (select 1 from public.days d where d.id = p_day and d.published) then raise exception 'unknown_day'; end if;
  if exists (select 1 from public.reactions r where r.day_id = p_day and r.emoji = p_emoji and r.device_id = p_device) then
    delete from public.reactions r where r.day_id = p_day and r.emoji = p_emoji and r.device_id = p_device;
  else
    if (select count(*) from public.reactions r where r.ip_hash = v_hash and r.created_at > now() - interval '1 hour') >= 150 then
      raise exception 'rate_limited';
    end if;
    insert into public.reactions (day_id, emoji, device_id, ip_hash) values (p_day, p_emoji, p_device, v_hash);
  end if;
  return query
    select e.k,
           (select count(*)::int from public.reactions r where r.day_id = p_day and r.emoji = e.k),
           exists (select 1 from public.reactions r where r.day_id = p_day and r.emoji = e.k and r.device_id = p_device)
    from unnest(array['heart','clap','fire','wow']) as e(k);
end $$;


ALTER FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "private"."secrets" (
    "key" "text" NOT NULL,
    "value" "text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "private"."secrets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "private"."trail_km" (
    "km" integer,
    "geom" "extensions"."geometry"
);


ALTER TABLE "private"."trail_km" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "private"."trail_points" (
    "id" bigint NOT NULL,
    "run_id" "uuid" NOT NULL,
    "file" "text" NOT NULL,
    "name" "text",
    "descr" "text",
    "sym" "text",
    "kind" "text",
    "geom" "extensions"."geometry" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "private"."trail_points" OWNER TO "postgres";


ALTER TABLE "private"."trail_points" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "private"."trail_points_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "private"."trail_tracks" (
    "id" bigint NOT NULL,
    "run_id" "uuid" NOT NULL,
    "file" "text" NOT NULL,
    "trk" integer NOT NULL,
    "seg" integer NOT NULL,
    "name" "text",
    "descr" "text",
    "kind" "text",
    "geom" "extensions"."geometry" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "private"."trail_tracks" OWNER TO "postgres";


ALTER TABLE "private"."trail_tracks" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "private"."trail_tracks_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."admin_push" (
    "endpoint" "text" NOT NULL,
    "p256dh" "text" NOT NULL,
    "auth" "text" NOT NULL,
    "kinds" "text"[] DEFAULT ARRAY['sponsor'::"text", 'gift'::"text", 'message'::"text", 'question'::"text"] NOT NULL,
    "fails" smallint DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "admin_push_auth_check" CHECK ((("char_length"("auth") >= 8) AND ("char_length"("auth") <= 100))),
    CONSTRAINT "admin_push_endpoint_check" CHECK ((("endpoint" ~ '^https://'::"text") AND ("char_length"("endpoint") <= 1000))),
    CONSTRAINT "admin_push_kinds_check" CHECK (("kinds" <@ ARRAY['sponsor'::"text", 'gift'::"text", 'message'::"text", 'question'::"text", 'follower'::"text"])),
    CONSTRAINT "admin_push_p256dh_check" CHECK ((("char_length"("p256dh") >= 20) AND ("char_length"("p256dh") <= 200)))
);


ALTER TABLE "public"."admin_push" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."admins" (
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."admins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."days" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "date" "date" NOT NULL,
    "day_number" integer NOT NULL,
    "kind" "text" DEFAULT 'hike'::"text" NOT NULL,
    "title" "text",
    "title_en" "text",
    "story" "text",
    "story_en" "text",
    "start_km" double precision,
    "end_km" double precision,
    "start_lng" double precision,
    "start_lat" double precision,
    "end_lng" double precision,
    "end_lat" double precision,
    "start_name" "text",
    "end_name" "text",
    "distance_km" double precision,
    "ascent_m" integer,
    "descent_m" integer,
    "moving_time_min" integer,
    "weather" "text",
    "mood" "text",
    "cover_media_id" "uuid",
    "track" "jsonb",
    "published" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "voice" "jsonb",
    CONSTRAINT "days_day_number_check" CHECK (("day_number" > 0)),
    CONSTRAINT "days_distance_km_check" CHECK ((("distance_km" IS NULL) OR (("distance_km" >= (0)::double precision) AND ("distance_km" <= (200)::double precision)))),
    CONSTRAINT "days_end_name_check" CHECK (("char_length"("end_name") <= 80)),
    CONSTRAINT "days_kind_check" CHECK (("kind" = ANY (ARRAY['hike'::"text", 'rest'::"text", 'transport'::"text"]))),
    CONSTRAINT "days_mood_check" CHECK (("char_length"("mood") <= 16)),
    CONSTRAINT "days_start_name_check" CHECK (("char_length"("start_name") <= 80)),
    CONSTRAINT "days_story_check" CHECK (("char_length"("story") <= 20000)),
    CONSTRAINT "days_story_en_check" CHECK (("char_length"("story_en") <= 20000)),
    CONSTRAINT "days_title_check" CHECK (("char_length"("title") <= 140)),
    CONSTRAINT "days_title_en_check" CHECK (("char_length"("title_en") <= 140)),
    CONSTRAINT "days_voice_check" CHECK ((("voice" IS NULL) OR (("jsonb_typeof"("voice") = 'object'::"text") AND ("char_length"(("voice")::"text") <= 4000)))),
    CONSTRAINT "days_weather_check" CHECK (("char_length"("weather") <= 16))
);


ALTER TABLE "public"."days" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."gifts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "text" NOT NULL,
    "amount_cents" integer NOT NULL,
    "currency" "text" DEFAULT 'eur'::"text" NOT NULL,
    "name" "text",
    "message" "text",
    "email" "text",
    "lang" "text" DEFAULT 'fr'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "gifts_amount_cents_check" CHECK (("amount_cents" > 0)),
    CONSTRAINT "gifts_currency_check" CHECK (("char_length"("currency") = 3)),
    CONSTRAINT "gifts_email_check" CHECK ((("email" IS NULL) OR ("char_length"("email") <= 200))),
    CONSTRAINT "gifts_lang_check" CHECK (("lang" = ANY (ARRAY['fr'::"text", 'en'::"text"]))),
    CONSTRAINT "gifts_message_check" CHECK ((("message" IS NULL) OR ("char_length"("message") <= 400))),
    CONSTRAINT "gifts_name_check" CHECK ((("name" IS NULL) OR ("char_length"("name") <= 60))),
    CONSTRAINT "gifts_session_id_check" CHECK (("session_id" ~ '^cs_(live|test)_[A-Za-z0-9_]{6,200}$'::"text"))
);


ALTER TABLE "public"."gifts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."media" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "day_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "path" "text",
    "thumb_path" "text",
    "embed_url" "text",
    "width" integer,
    "height" integer,
    "duration_s" real,
    "bytes" bigint,
    "taken_at" timestamp with time zone,
    "lng" double precision,
    "lat" double precision,
    "caption" "text",
    "caption_en" "text",
    "sort" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "media_caption_check" CHECK (("char_length"("caption") <= 500)),
    CONSTRAINT "media_caption_en_check" CHECK (("char_length"("caption_en") <= 500)),
    CONSTRAINT "media_embed_url_check" CHECK ((("embed_url" IS NULL) OR ("embed_url" ~* '^https://'::"text"))),
    CONSTRAINT "media_kind_check" CHECK (("kind" = ANY (ARRAY['photo'::"text", 'video'::"text", 'embed'::"text"])))
);


ALTER TABLE "public"."media" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "day_id" "uuid",
    "author" "text" NOT NULL,
    "body" "text" NOT NULL,
    "device_id" "uuid",
    "ip_hash" "text",
    "hidden" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "messages_author_check" CHECK ((("char_length"("btrim"("author")) >= 1) AND ("char_length"("btrim"("author")) <= 40))),
    CONSTRAINT "messages_body_check" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 800)))
);


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parcels" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "place" "text" NOT NULL,
    "km" double precision,
    "status" "text" DEFAULT 'planned'::"text" NOT NULL,
    "sent_on" "date",
    "contents" "text",
    "tracking" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parcels_contents_check" CHECK ((("contents" IS NULL) OR ("length"("contents") <= 2000))),
    CONSTRAINT "parcels_km_check" CHECK ((("km" IS NULL) OR (("km" >= (0)::double precision) AND ("km" <= (4000)::double precision)))),
    CONSTRAINT "parcels_place_check" CHECK ((("length"("place") >= 1) AND ("length"("place") <= 200))),
    CONSTRAINT "parcels_status_check" CHECK (("status" = ANY (ARRAY['planned'::"text", 'sent'::"text", 'collected'::"text"]))),
    CONSTRAINT "parcels_tracking_check" CHECK ((("tracking" IS NULL) OR ("length"("tracking") <= 200)))
);


ALTER TABLE "public"."parcels" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."positions" (
    "id" bigint NOT NULL,
    "recorded_at" timestamp with time zone NOT NULL,
    "lng" double precision NOT NULL,
    "lat" double precision NOT NULL,
    "alt" real,
    "acc" real,
    "speed" real,
    "batt" smallint,
    "source" "text" NOT NULL,
    "note" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "positions_lat_check" CHECK ((("lat" >= ('-90'::integer)::double precision) AND ("lat" <= (90)::double precision))),
    CONSTRAINT "positions_lng_check" CHECK ((("lng" >= ('-180'::integer)::double precision) AND ("lng" <= (180)::double precision))),
    CONSTRAINT "positions_note_check" CHECK (("char_length"("note") <= 280)),
    CONSTRAINT "positions_source_check" CHECK (("source" = ANY (ARRAY['owntracks'::"text", 'checkin'::"text", 'photo'::"text", 'manual'::"text"])))
);


ALTER TABLE "public"."positions" OWNER TO "postgres";


ALTER TABLE "public"."positions" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."positions_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."push_sent" (
    "day_id" "uuid" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "phones" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."push_sent" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."push_subs" (
    "endpoint" "text" NOT NULL,
    "p256dh" "text" NOT NULL,
    "auth" "text" NOT NULL,
    "lang" "text" DEFAULT 'fr'::"text" NOT NULL,
    "device_id" "uuid",
    "ip_hash" "text",
    "fails" integer DEFAULT 0 NOT NULL,
    "hello_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "push_subs_auth_check" CHECK ((("char_length"("auth") >= 10) AND ("char_length"("auth") <= 100))),
    CONSTRAINT "push_subs_endpoint_check" CHECK ((("char_length"("endpoint") <= 1000) AND ("endpoint" ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'::"text"))),
    CONSTRAINT "push_subs_lang_check" CHECK (("lang" = ANY (ARRAY['fr'::"text", 'en'::"text"]))),
    CONSTRAINT "push_subs_p256dh_check" CHECK ((("char_length"("p256dh") >= 40) AND ("char_length"("p256dh") <= 200)))
);


ALTER TABLE "public"."push_subs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."questions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "author" "text" NOT NULL,
    "body" "text" NOT NULL,
    "answer" "text",
    "answer_en" "text",
    "published" boolean DEFAULT false NOT NULL,
    "answered_at" timestamp with time zone,
    "device_id" "uuid",
    "ip_hash" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "questions_answer_check" CHECK ((("answer" IS NULL) OR ("char_length"("answer") <= 4000))),
    CONSTRAINT "questions_answer_en_check" CHECK ((("answer_en" IS NULL) OR ("char_length"("answer_en") <= 4000))),
    CONSTRAINT "questions_author_check" CHECK ((("char_length"("btrim"("author")) >= 1) AND ("char_length"("btrim"("author")) <= 40))),
    CONSTRAINT "questions_body_check" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 400)))
);


ALTER TABLE "public"."questions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."reactions" (
    "day_id" "uuid" NOT NULL,
    "emoji" "text" NOT NULL,
    "device_id" "uuid" NOT NULL,
    "ip_hash" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "reactions_emoji_check" CHECK (("emoji" = ANY (ARRAY['heart'::"text", 'clap'::"text", 'fire'::"text", 'wow'::"text"])))
);


ALTER TABLE "public"."reactions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."settings" (
    "id" smallint DEFAULT 1 NOT NULL,
    "site_title" "text" DEFAULT 'Te Araroa'::"text" NOT NULL,
    "site_tagline_fr" "text" DEFAULT 'Île du Sud · de Ship Cove à Bluff'::"text" NOT NULL,
    "site_tagline_en" "text" DEFAULT 'South Island · Ship Cove to Bluff'::"text" NOT NULL,
    "hiker_name" "text",
    "intro_fr" "text",
    "intro_en" "text",
    "start_date" "date",
    "target_end_date" "date",
    "direction" "text" DEFAULT 'sobo'::"text" NOT NULL,
    "position_delay_minutes" integer DEFAULT 0 NOT NULL,
    "linz_api_key" "text",
    "trail_version" "text",
    "trail_total_km" double precision,
    "trail_updated_at" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "gear" "jsonb",
    "sponsor_pay_link" "text",
    CONSTRAINT "settings_direction_check" CHECK (("direction" = ANY (ARRAY['sobo'::"text", 'nobo'::"text"]))),
    CONSTRAINT "settings_id_check" CHECK (("id" = 1)),
    CONSTRAINT "settings_position_delay_minutes_check" CHECK ((("position_delay_minutes" >= 0) AND ("position_delay_minutes" <= 2880))),
    CONSTRAINT "settings_sponsor_pay_link_check" CHECK ((("sponsor_pay_link" IS NULL) OR ("sponsor_pay_link" ~ '^https://(buy|donate)\.stripe\.com/[A-Za-z0-9_]+$'::"text")))
);


ALTER TABLE "public"."settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sponsor_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "spot_id" "text" NOT NULL,
    "spot_label" "text" NOT NULL,
    "name" "text" NOT NULL,
    "contact" "text" NOT NULL,
    "link" "text",
    "offer" "text",
    "message" "text",
    "lang" "text" DEFAULT 'fr'::"text" NOT NULL,
    "status" "text" DEFAULT 'new'::"text" NOT NULL,
    "amount_cents" integer,
    "currency" "text",
    "pay_url" "text",
    "checkout_id" "text",
    "paid_at" timestamp with time zone,
    "device_id" "uuid",
    "ip_hash" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "kind" "text" DEFAULT 'ask'::"text" NOT NULL,
    "hold_until" timestamp with time zone,
    "logo_tmp" "text",
    CONSTRAINT "sponsor_requests_amount_cents_check" CHECK ((("amount_cents" IS NULL) OR (("amount_cents" >= 100) AND ("amount_cents" <= 10000000)))),
    CONSTRAINT "sponsor_requests_checkout_id_check" CHECK ((("checkout_id" IS NULL) OR ("char_length"("checkout_id") <= 200))),
    CONSTRAINT "sponsor_requests_contact_check" CHECK ((("char_length"("btrim"("contact")) >= 1) AND ("char_length"("btrim"("contact")) <= 120))),
    CONSTRAINT "sponsor_requests_currency_check" CHECK ((("currency" IS NULL) OR ("currency" = ANY (ARRAY['nzd'::"text", 'eur'::"text"])))),
    CONSTRAINT "sponsor_requests_kind_check" CHECK (("kind" = ANY (ARRAY['ask'::"text", 'buy'::"text"]))),
    CONSTRAINT "sponsor_requests_km_only" CHECK (("spot_id" ~ '^km-[0-9]{1,4}$'::"text")),
    CONSTRAINT "sponsor_requests_lang_check" CHECK (("lang" = ANY (ARRAY['fr'::"text", 'en'::"text"]))),
    CONSTRAINT "sponsor_requests_link_check" CHECK ((("link" IS NULL) OR ("char_length"("link") <= 200))),
    CONSTRAINT "sponsor_requests_logo_tmp_check" CHECK ((("logo_tmp" IS NULL) OR ("logo_tmp" ~ '^[0-9a-f-]{36}\.png$'::"text"))),
    CONSTRAINT "sponsor_requests_message_check" CHECK ((("message" IS NULL) OR ("char_length"("message") <= 400))),
    CONSTRAINT "sponsor_requests_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 60))),
    CONSTRAINT "sponsor_requests_offer_check" CHECK ((("offer" IS NULL) OR ("char_length"("offer") <= 60))),
    CONSTRAINT "sponsor_requests_pay_url_check" CHECK ((("pay_url" IS NULL) OR (("pay_url" ~ '^https://(buy|checkout)\.stripe\.com/'::"text") AND ("char_length"("pay_url") <= 600)))),
    CONSTRAINT "sponsor_requests_spot_id_check" CHECK (("spot_id" ~ '^[a-z0-9-]{1,80}$'::"text")),
    CONSTRAINT "sponsor_requests_spot_label_check" CHECK ((("char_length"("spot_label") >= 1) AND ("char_length"("spot_label") <= 120))),
    CONSTRAINT "sponsor_requests_status_check" CHECK (("status" = ANY (ARRAY['new'::"text", 'done'::"text", 'pending'::"text", 'paid'::"text", 'expired'::"text", 'conflict'::"text"])))
);


ALTER TABLE "public"."sponsor_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sponsor_spots" (
    "spot_id" "text" NOT NULL,
    "name" "text" NOT NULL,
    "logo" "text",
    "link" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "message" "text",
    CONSTRAINT "sponsor_spots_km_only" CHECK (("spot_id" ~ '^km-[0-9]{1,4}$'::"text")),
    CONSTRAINT "sponsor_spots_link_check" CHECK ((("link" IS NULL) OR (("link" ~ '^https://[^\s]+$'::"text") AND ("char_length"("link") <= 300)))),
    CONSTRAINT "sponsor_spots_logo_check" CHECK ((("logo" IS NULL) OR ("logo" ~ '^sponsors/[A-Za-z0-9._-]{1,120}$'::"text"))),
    CONSTRAINT "sponsor_spots_message_check" CHECK ((("message" IS NULL) OR ("char_length"("message") <= 400))),
    CONSTRAINT "sponsor_spots_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 60))),
    CONSTRAINT "sponsor_spots_spot_id_check" CHECK (("spot_id" ~ '^[a-z0-9-]{1,80}$'::"text"))
);


ALTER TABLE "public"."sponsor_spots" OWNER TO "postgres";


ALTER TABLE ONLY "private"."secrets"
    ADD CONSTRAINT "secrets_pkey" PRIMARY KEY ("key");



ALTER TABLE ONLY "private"."trail_points"
    ADD CONSTRAINT "trail_points_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "private"."trail_tracks"
    ADD CONSTRAINT "trail_tracks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."admin_push"
    ADD CONSTRAINT "admin_push_pkey" PRIMARY KEY ("endpoint");



ALTER TABLE ONLY "public"."admins"
    ADD CONSTRAINT "admins_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."days"
    ADD CONSTRAINT "days_date_key" UNIQUE ("date");



ALTER TABLE ONLY "public"."days"
    ADD CONSTRAINT "days_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."gifts"
    ADD CONSTRAINT "gifts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."gifts"
    ADD CONSTRAINT "gifts_session_id_key" UNIQUE ("session_id");



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parcels"
    ADD CONSTRAINT "parcels_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."positions"
    ADD CONSTRAINT "positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."positions"
    ADD CONSTRAINT "positions_source_recorded_at_key" UNIQUE ("source", "recorded_at");



ALTER TABLE ONLY "public"."push_sent"
    ADD CONSTRAINT "push_sent_pkey" PRIMARY KEY ("day_id");



ALTER TABLE ONLY "public"."push_subs"
    ADD CONSTRAINT "push_subs_pkey" PRIMARY KEY ("endpoint");



ALTER TABLE ONLY "public"."questions"
    ADD CONSTRAINT "questions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."reactions"
    ADD CONSTRAINT "reactions_pkey" PRIMARY KEY ("day_id", "emoji", "device_id");



ALTER TABLE ONLY "public"."settings"
    ADD CONSTRAINT "settings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sponsor_requests"
    ADD CONSTRAINT "sponsor_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sponsor_spots"
    ADD CONSTRAINT "sponsor_spots_pkey" PRIMARY KEY ("spot_id");



CREATE INDEX "trail_km_gix" ON "private"."trail_km" USING "gist" ("geom");



CREATE INDEX "trail_points_gix" ON "private"."trail_points" USING "gist" ("geom");



CREATE INDEX "trail_points_run_idx" ON "private"."trail_points" USING "btree" ("run_id");



CREATE INDEX "trail_tracks_gix" ON "private"."trail_tracks" USING "gist" ("geom");



CREATE INDEX "trail_tracks_run_idx" ON "private"."trail_tracks" USING "btree" ("run_id");



CREATE INDEX "days_cover_idx" ON "public"."days" USING "btree" ("cover_media_id");



CREATE INDEX "days_date_idx" ON "public"."days" USING "btree" ("date");



CREATE INDEX "media_day_idx" ON "public"."media" USING "btree" ("day_id", "sort");



CREATE INDEX "messages_day_idx" ON "public"."messages" USING "btree" ("day_id", "created_at");



CREATE INDEX "positions_time_idx" ON "public"."positions" USING "btree" ("recorded_at" DESC);



CREATE INDEX "reactions_ip_idx" ON "public"."reactions" USING "btree" ("ip_hash", "created_at");



CREATE INDEX "sponsor_requests_recent" ON "public"."sponsor_requests" USING "btree" ("created_at" DESC);



CREATE INDEX "sponsor_requests_waiting" ON "public"."sponsor_requests" USING "btree" ("spot_id") WHERE ("status" = 'pending'::"text");



CREATE OR REPLACE TRIGGER "days_touch" BEFORE UPDATE ON "public"."days" FOR EACH ROW EXECUTE FUNCTION "private"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "parcels_touch" BEFORE UPDATE ON "public"."parcels" FOR EACH ROW EXECUTE FUNCTION "private"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "settings_touch" BEFORE UPDATE ON "public"."settings" FOR EACH ROW EXECUTE FUNCTION "private"."touch_updated_at"();



CREATE OR REPLACE TRIGGER "tell_ewan" AFTER INSERT ON "public"."gifts" FOR EACH ROW EXECUTE FUNCTION "private"."tell_ewan"();



CREATE OR REPLACE TRIGGER "tell_ewan" AFTER INSERT ON "public"."messages" FOR EACH ROW EXECUTE FUNCTION "private"."tell_ewan"();



CREATE OR REPLACE TRIGGER "tell_ewan" AFTER INSERT ON "public"."push_subs" FOR EACH ROW EXECUTE FUNCTION "private"."tell_ewan"();



CREATE OR REPLACE TRIGGER "tell_ewan" AFTER INSERT ON "public"."questions" FOR EACH ROW EXECUTE FUNCTION "private"."tell_ewan"();



CREATE OR REPLACE TRIGGER "tell_ewan" AFTER INSERT ON "public"."sponsor_requests" FOR EACH ROW EXECUTE FUNCTION "private"."tell_ewan"();



CREATE OR REPLACE TRIGGER "tell_ewan_paid" AFTER UPDATE OF "status" ON "public"."sponsor_requests" FOR EACH ROW WHEN ((("new"."status" = ANY (ARRAY['paid'::"text", 'conflict'::"text"])) AND ("old"."status" IS DISTINCT FROM "new"."status"))) EXECUTE FUNCTION "private"."tell_ewan"();



ALTER TABLE ONLY "public"."admins"
    ADD CONSTRAINT "admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."days"
    ADD CONSTRAINT "days_cover_fk" FOREIGN KEY ("cover_media_id") REFERENCES "public"."media"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."media"
    ADD CONSTRAINT "media_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "public"."days"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "public"."days"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."push_sent"
    ADD CONSTRAINT "push_sent_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "public"."days"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."reactions"
    ADD CONSTRAINT "reactions_day_id_fkey" FOREIGN KEY ("day_id") REFERENCES "public"."days"("id") ON DELETE CASCADE;



CREATE POLICY "Ewan adds a phone" ON "public"."admin_push" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan answers questions" ON "public"."questions" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan changes a phone" ON "public"."admin_push" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan deletes a gift" ON "public"."gifts" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan deletes questions" ON "public"."questions" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan deletes requests" ON "public"."sponsor_requests" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan frees spots" ON "public"."sponsor_spots" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan gives spots" ON "public"."sponsor_spots" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan handles requests" ON "public"."sponsor_requests" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan reads every question" ON "public"."questions" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan reads his phones" ON "public"."admin_push" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan reads requests" ON "public"."sponsor_requests" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan reads the gifts" ON "public"."gifts" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan removes a phone" ON "public"."admin_push" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "Ewan renames spots" ON "public"."sponsor_spots" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."admin_push" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."admins" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "admins can read themselves" ON "public"."admins" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "admins delete days" ON "public"."days" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins delete media" ON "public"."media" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins delete messages" ON "public"."messages" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins delete positions" ON "public"."positions" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins insert days" ON "public"."days" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins insert media" ON "public"."media" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins insert positions" ON "public"."positions" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins update days" ON "public"."days" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins update media" ON "public"."media" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins update messages" ON "public"."messages" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins update positions" ON "public"."positions" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "admins update settings" ON "public"."settings" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "answered questions are public" ON "public"."questions" FOR SELECT TO "authenticated", "anon" USING (("published" AND ("answer" IS NOT NULL)));



ALTER TABLE "public"."days" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."gifts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."media" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "media of published days is public" ON "public"."media" FOR SELECT TO "authenticated", "anon" USING ((( SELECT "public"."is_admin"() AS "is_admin") OR (EXISTS ( SELECT 1
   FROM "public"."days" "d"
  WHERE (("d"."id" = "media"."day_id") AND "d"."published")))));



ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "only Ewan adds parcels" ON "public"."parcels" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "only Ewan changes his parcels" ON "public"."parcels" FOR UPDATE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin")) WITH CHECK (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "only Ewan reads his parcels" ON "public"."parcels" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "only Ewan reads the notes" ON "public"."messages" FOR SELECT TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



CREATE POLICY "only Ewan removes his parcels" ON "public"."parcels" FOR DELETE TO "authenticated" USING (( SELECT "public"."is_admin"() AS "is_admin"));



ALTER TABLE "public"."parcels" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."positions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "positions are public after the privacy delay" ON "public"."positions" FOR SELECT TO "authenticated", "anon" USING ((( SELECT "public"."is_admin"() AS "is_admin") OR (("recorded_at" <= ("now"() - "make_interval"("mins" => ( SELECT "s"."position_delay_minutes"
   FROM "public"."settings" "s"
  WHERE ("s"."id" = 1))))) AND ("recorded_at" >= COALESCE(( SELECT (("s"."start_date")::timestamp without time zone AT TIME ZONE 'Pacific/Auckland'::"text") AS "timezone"
   FROM "public"."settings" "s"
  WHERE ("s"."id" = 1)), 'infinity'::timestamp with time zone)))));



CREATE POLICY "published days are public" ON "public"."days" FOR SELECT TO "authenticated", "anon" USING (("published" OR ( SELECT "public"."is_admin"() AS "is_admin")));



ALTER TABLE "public"."push_sent" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."push_subs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."questions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."reactions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."settings" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "settings are public" ON "public"."settings" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."sponsor_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."sponsor_spots" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "sponsored spots are public" ON "public"."sponsor_spots" FOR SELECT TO "authenticated", "anon" USING (true);



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



REVOKE ALL ON FUNCTION "private"."tell_ewan"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "public"."admin_set_stripe_key"("p_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_set_stripe_key"("p_key" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."admin_set_stripe_key"("p_key" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_set_stripe_key"("p_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_storage_usage"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_storage_usage"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_storage_usage"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_stripe_key_hint"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_stripe_key_hint"() TO "anon";
GRANT ALL ON FUNCTION "public"."admin_stripe_key_hint"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_stripe_key_hint"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."admin_tracking_config"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."admin_tracking_config"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."admin_tracking_config"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."ask_question"("p_author" "text", "p_body" "text", "p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_message_counts"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_message_counts"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_reactions"("p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_reactions"("p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_reactions"("p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_reactions"("p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."post_message"("p_day" "uuid", "p_author" "text", "p_body" "text", "p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."push_stats"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."push_stats"() TO "anon";
GRANT ALL ON FUNCTION "public"."push_stats"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."push_stats"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."push_subscribe"("p_endpoint" "text", "p_p256dh" "text", "p_auth" "text", "p_lang" "text", "p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."push_unsubscribe"("p_endpoint" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."request_sponsor"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_offer" "text", "p_message" "text", "p_lang" "text", "p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."start_purchase"("p_spot" "text", "p_label" "text", "p_name" "text", "p_contact" "text", "p_link" "text", "p_message" "text", "p_amount_cents" integer, "p_lang" "text", "p_device" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_add_admin"("p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_add_admin"("p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_get_secret"("p_key" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_get_secret"("p_key" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_init_secret"("p_key" "text", "p_value" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_init_secret"("p_key" "text", "p_value" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_set_secret"("p_key" "text", "p_value" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_set_secret"("p_key" "text", "p_value" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_trail_build"("p_run" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_trail_build"("p_run" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."svc_trail_ingest"("p_run" "uuid", "p_file" "text", "p_tracks" "jsonb", "p_points" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."svc_trail_ingest"("p_run" "uuid", "p_file" "text", "p_tracks" "jsonb", "p_points" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."toggle_reaction"("p_day" "uuid", "p_emoji" "text", "p_device" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."admin_push" TO "service_role";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."admin_push" TO "authenticated";



GRANT SELECT,MAINTAIN ON TABLE "public"."admins" TO "authenticated";
GRANT ALL ON TABLE "public"."admins" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."days" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."days" TO "authenticated";
GRANT ALL ON TABLE "public"."days" TO "service_role";



GRANT ALL ON TABLE "public"."gifts" TO "service_role";
GRANT SELECT,DELETE ON TABLE "public"."gifts" TO "authenticated";



GRANT SELECT,MAINTAIN ON TABLE "public"."media" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."media" TO "authenticated";
GRANT ALL ON TABLE "public"."media" TO "service_role";



GRANT REFERENCES,TRIGGER,TRUNCATE,MAINTAIN ON TABLE "public"."messages" TO "anon";
GRANT INSERT,REFERENCES,DELETE,TRIGGER,TRUNCATE,MAINTAIN,UPDATE ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT SELECT("id") ON TABLE "public"."messages" TO "authenticated";



GRANT SELECT("day_id") ON TABLE "public"."messages" TO "authenticated";



GRANT SELECT("author") ON TABLE "public"."messages" TO "authenticated";



GRANT SELECT("body") ON TABLE "public"."messages" TO "authenticated";



GRANT SELECT("hidden"),UPDATE("hidden") ON TABLE "public"."messages" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."messages" TO "authenticated";



GRANT ALL ON TABLE "public"."parcels" TO "authenticated";
GRANT ALL ON TABLE "public"."parcels" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."positions" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."positions" TO "authenticated";
GRANT ALL ON TABLE "public"."positions" TO "service_role";



GRANT ALL ON SEQUENCE "public"."positions_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."positions_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."positions_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."push_sent" TO "service_role";



GRANT ALL ON TABLE "public"."push_subs" TO "service_role";



GRANT ALL ON TABLE "public"."questions" TO "service_role";
GRANT DELETE ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("id") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("id") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("author") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("author") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("body") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("body") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("answer") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("answer"),UPDATE("answer") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("answer_en") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("answer_en"),UPDATE("answer_en") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("published") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("published"),UPDATE("published") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("answered_at") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("answered_at"),UPDATE("answered_at") ON TABLE "public"."questions" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."questions" TO "anon";
GRANT SELECT("created_at") ON TABLE "public"."questions" TO "authenticated";



GRANT ALL ON TABLE "public"."reactions" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."settings" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."settings" TO "authenticated";
GRANT ALL ON TABLE "public"."settings" TO "service_role";



GRANT ALL ON TABLE "public"."sponsor_requests" TO "service_role";
GRANT DELETE ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("id") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("spot_id") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("spot_label") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("name") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("contact") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("link") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("offer") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("message") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("lang") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("status"),UPDATE("status") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("amount_cents"),UPDATE("amount_cents") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("currency"),UPDATE("currency") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("pay_url"),UPDATE("pay_url") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("checkout_id") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("paid_at"),UPDATE("paid_at") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("created_at") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("kind") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("hold_until") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT SELECT("logo_tmp"),UPDATE("logo_tmp") ON TABLE "public"."sponsor_requests" TO "authenticated";



GRANT ALL ON TABLE "public"."sponsor_spots" TO "service_role";
GRANT SELECT ON TABLE "public"."sponsor_spots" TO "anon";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "public"."sponsor_spots" TO "authenticated";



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







