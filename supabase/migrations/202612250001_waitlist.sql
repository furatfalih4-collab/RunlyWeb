-- The site waitlist. The browser talks to Supabase with the publishable key, so
-- every rule lives here: tables are closed, and people act only through the
-- functions below, which check who is asking.
create schema if not exists runly_private;
revoke all on schema runly_private from public;

-- One row anyone may read, and the only thing sent over Realtime. No personal data.
create table public.waitlist_state (
  id boolean primary key default true check (id),
  active boolean not null default true,
  joined integer not null default 0 check (joined >= 0),
  -- Goes up whenever someone's access changes, so waiting pages know to ask again.
  access_revision integer not null default 0
);
insert into public.waitlist_state default values;
alter table public.waitlist_state enable row level security;
revoke all on public.waitlist_state from public, anon, authenticated;
grant select on public.waitlist_state to anon, authenticated;
create policy waitlist_state_read on public.waitlist_state for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.waitlist_state;

create table runly_private.waitlist (
  position bigint generated always as identity primary key,
  user_id uuid not null unique references auth.users on delete cascade,
  email text not null,
  name text not null check (char_length(name) between 1 and 60),
  policy_version text not null,
  joined_at timestamptz not null default now(),
  approved_at timestamptz
);
create index waitlist_waiting on runly_private.waitlist (position) where approved_at is null;

-- Admins are named by email. Add one in the SQL editor; there is no way in from the site.
create table runly_private.waitlist_admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);

create table runly_private.waitlist_mail (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('access', 'launch')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts integer not null default 0,
  error text,
  unique (user_id, kind)
);

create table runly_private.waitlist_log (
  id bigint generated always as identity primary key,
  actor text not null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);
alter table runly_private.waitlist enable row level security;
alter table runly_private.waitlist_admins enable row level security;
alter table runly_private.waitlist_mail enable row level security;
alter table runly_private.waitlist_log enable row level security;
revoke all on all tables in schema runly_private from public, anon, authenticated;

create function runly_private.count_waitlist() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.waitlist_state set joined = greatest(0, joined + case tg_op when 'INSERT' then 1 else -1 end)
  -- Supabase refuses an update without a condition, even inside a function.
  where id;
  return null;
end $$;
create trigger count_waitlist after insert or delete on runly_private.waitlist
for each row execute function runly_private.count_waitlist();

-- The confirmed email of whoever is asking, read from the account rather than the token.
create function runly_private.confirmed_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null
$$;
create function runly_private.require_waitlist_admin() returns text
language plpgsql stable security definer set search_path = '' as $$
declare who text := runly_private.confirmed_email();
begin
  if who is null or not exists (select 1 from runly_private.waitlist_admins a where a.email = who) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return who;
end $$;

-- What a signed-in person may know about themselves.
create function public.waitlist_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', exists (select 1 from runly_private.waitlist_admins a where a.email = runly_private.confirmed_email()),
    'entry', (
      select jsonb_build_object(
        'name', w.name,
        'number', w.position,
        'ahead', (select count(*) from runly_private.waitlist x where x.approved_at is null and x.position < w.position),
        'joined_at', w.joined_at,
        'approved', w.approved_at is not null)
      from runly_private.waitlist w where w.user_id = auth.uid()))
$$;

create function public.waitlist_join(display_name text, agreed_version text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who text := runly_private.confirmed_email();
  clean text := btrim(regexp_replace(display_name, '\s+', ' ', 'g'));
begin
  if who is null then
    raise exception 'Confirm your email first.' using errcode = '42501';
  end if;
  if clean is null or char_length(clean) not between 1 and 60 or clean ~ '[[:cntrl:]<>@]' or clean ~* '(https?:|www\.)' then
    raise exception 'Enter a name without links or symbols like @.' using errcode = '22023';
  end if;
  if agreed_version is null or agreed_version !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Agree to the terms first.' using errcode = '22023';
  end if;
  -- Checked first so a repeat visit does not use up a number.
  if not exists (select 1 from runly_private.waitlist where user_id = auth.uid()) then
    insert into runly_private.waitlist (user_id, email, name, policy_version)
    values (auth.uid(), who, clean, agreed_version) on conflict (user_id) do nothing;
  end if;
  return public.waitlist_me();
end $$;

-- Leaving removes the person's waitlist record. Their sign-in may be used elsewhere, so it stays.
create function public.waitlist_leave() returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from runly_private.waitlist_mail where user_id = auth.uid();
  delete from runly_private.waitlist where user_id = auth.uid();
end $$;

create function public.waitlist_admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform runly_private.require_waitlist_admin();
  return (select jsonb_build_object(
    'active', s.active,
    'joined', s.joined,
    'approved', (select count(*) from runly_private.waitlist where approved_at is not null),
    'days', (
      select jsonb_agg(jsonb_build_object('day', d.day, 'joined', (
        select count(*) from runly_private.waitlist w
        where w.joined_at >= d.day::timestamp at time zone 'utc'
          and w.joined_at < (d.day + 1)::timestamp at time zone 'utc')) order by d.day)
      from (select (now() at time zone 'utc')::date - n as day from generate_series(0, 13) n) d),
    'mail', (select jsonb_build_object(
      'waiting', count(*) filter (where sent_at is null and attempts < 5),
      'failed', count(*) filter (where sent_at is null and attempts >= 5),
      'sent', count(*) filter (where sent_at is not null)) from runly_private.waitlist_mail),
    'log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc), '[]'::jsonb)
      from (select * from runly_private.waitlist_log order by id desc limit 20) l))
  from public.waitlist_state s);
end $$;

create function public.waitlist_admin_people(find text default '', show text default 'all', skip integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare needle text := lower(btrim(coalesce(find, '')));
begin
  perform runly_private.require_waitlist_admin();
  return (
    with matching as (
      select w.* from runly_private.waitlist w
      where (needle = '' or strpos(lower(w.name), needle) > 0 or strpos(lower(w.email), needle) > 0)
        and (show = 'all' or (show = 'waiting') = (w.approved_at is null)))
    select jsonb_build_object(
      'total', (select count(*) from matching),
      'people', coalesce((select jsonb_agg(jsonb_build_object(
          'number', p.position, 'name', p.name, 'email', p.email,
          'joined_at', p.joined_at, 'approved_at', p.approved_at,
          'mailed_at', (select max(m.sent_at) from runly_private.waitlist_mail m where m.user_id = p.user_id)
        ) order by p.position)
        from (select * from matching order by position limit 50 offset greatest(0, skip)) p), '[]'::jsonb)));
end $$;

-- Gives access to, or takes it from, the people with these numbers.
create function public.waitlist_admin_access(numbers bigint[], approve boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  who text := runly_private.require_waitlist_admin();
  changed uuid[];
begin
  if coalesce(cardinality(numbers), 0) not between 1 and 500 or approve is null then
    raise exception 'Choose between 1 and 500 people.' using errcode = '22023';
  end if;
  with done as (
    update runly_private.waitlist set approved_at = case when approve then now() end
    where position = any (numbers) and (approved_at is null) = approve returning user_id)
  select coalesce(array_agg(user_id), '{}') into changed from done;
  if cardinality(changed) = 0 then return 0; end if;
  if approve then
    insert into runly_private.waitlist_mail (user_id, kind) select unnest(changed), 'access'
    on conflict (user_id, kind) do nothing;
  else
    delete from runly_private.waitlist_mail
    where user_id = any (changed) and kind = 'access' and sent_at is null;
  end if;
  update public.waitlist_state set access_revision = access_revision + 1 where id;
  insert into runly_private.waitlist_log (actor, action, detail)
  values (who, case when approve then 'Gave access' else 'Removed access' end,
    (select string_agg(w.name || ' (' || w.email || ')', ', ' order by w.position)
     from (select * from runly_private.waitlist where user_id = any (changed) order by position limit 5) w)
    || case when cardinality(changed) > 5 then ' and ' || cardinality(changed) - 5 || ' more' else '' end);
  return cardinality(changed);
end $$;

-- The next people in line, in order.
create function public.waitlist_admin_next(amount integer) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform runly_private.require_waitlist_admin();
  if amount is null or amount not between 1 and 500 then
    raise exception 'Choose between 1 and 500 people.' using errcode = '22023';
  end if;
  if not exists (select 1 from runly_private.waitlist where approved_at is null) then return 0; end if;
  return public.waitlist_admin_access(array(
    select position from runly_private.waitlist where approved_at is null order by position limit amount), true);
end $$;

-- Stopping the waitlist opens the site to everyone. The launch email is optional and goes out once per person.
create function public.waitlist_admin_switch(turn_on boolean, send_launch boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare who text := runly_private.require_waitlist_admin();
begin
  if turn_on is null then raise exception 'Choose on or off.' using errcode = '22023'; end if;
  update public.waitlist_state set active = turn_on, access_revision = access_revision + 1 where active <> turn_on;
  if not found then return; end if;
  if turn_on then
    delete from runly_private.waitlist_mail where kind = 'launch' and sent_at is null;
  elsif send_launch then
    -- People who already have access were told when they got it.
    insert into runly_private.waitlist_mail (user_id, kind)
    select user_id, 'launch' from runly_private.waitlist where approved_at is null order by position
    on conflict (user_id, kind) do nothing;
  end if;
  insert into runly_private.waitlist_log (actor, action, detail) values (who,
    case when turn_on then 'Started the waitlist' else 'Stopped the waitlist' end,
    case when not turn_on and send_launch then 'Launch email sent to everyone waiting' else '' end);
end $$;

create function public.waitlist_is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from runly_private.waitlist_admins a where a.email = runly_private.confirmed_email())
$$;
create function public.waitlist_admin_retry_mail() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform runly_private.require_waitlist_admin();
  update runly_private.waitlist_mail set attempts = 0, claimed_at = null, error = null where sent_at is null;
end $$;

-- Only the email function, using the secret key, can take and finish messages.
create function public.waitlist_mail_claim() returns jsonb
language sql security definer set search_path = '' as $$
  with next as (
    select id from runly_private.waitlist_mail
    where sent_at is null and attempts < 5 and (claimed_at is null or claimed_at < now() - interval '2 minutes')
    order by id limit 100 for update skip locked),
  taken as (
    update runly_private.waitlist_mail m set claimed_at = now(), attempts = attempts + 1
    from next where m.id = next.id returning m.id, m.user_id, m.kind)
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'name', w.name, 'email', w.email) order by t.id), '[]'::jsonb)
  from taken t join runly_private.waitlist w on w.user_id = t.user_id
$$;
create function public.waitlist_mail_finish(ids bigint[], problem text default null) returns void
language sql security definer set search_path = '' as $$
  update runly_private.waitlist_mail
  set sent_at = case when problem is null then now() end, claimed_at = null, error = left(problem, 300)
  where id = any (ids) and sent_at is null
$$;

revoke execute on all functions in schema runly_private from public, anon, authenticated;
revoke execute on function
  public.waitlist_me(), public.waitlist_join(text, text), public.waitlist_leave(), public.waitlist_is_admin(),
  public.waitlist_admin_overview(), public.waitlist_admin_people(text, text, integer),
  public.waitlist_admin_access(bigint[], boolean), public.waitlist_admin_next(integer),
  public.waitlist_admin_switch(boolean, boolean), public.waitlist_admin_retry_mail(),
  public.waitlist_mail_claim(), public.waitlist_mail_finish(bigint[], text)
from public, anon, authenticated;
grant execute on function
  public.waitlist_me(), public.waitlist_join(text, text), public.waitlist_leave(), public.waitlist_is_admin(),
  public.waitlist_admin_overview(), public.waitlist_admin_people(text, text, integer),
  public.waitlist_admin_access(bigint[], boolean), public.waitlist_admin_next(integer),
  public.waitlist_admin_switch(boolean, boolean), public.waitlist_admin_retry_mail()
to authenticated;
grant execute on function public.waitlist_mail_claim(), public.waitlist_mail_finish(bigint[], text) to service_role;
