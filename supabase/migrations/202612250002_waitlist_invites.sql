-- Invites. Friends who join through someone's link move that person ahead of
-- everyone with fewer friends. Ties go to whoever joined first.
alter table runly_private.waitlist
  add column invite_code text not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) unique,
  add column invited_by uuid references auth.users on delete set null,
  add column invites integer not null default 0 check (invites >= 0),
  -- The address without tags such as "+2", so one inbox cannot count as many friends.
  add column mailbox text;
create index waitlist_order on runly_private.waitlist (invites desc, position) where approved_at is null;
create index waitlist_mailbox on runly_private.waitlist (mailbox);

create function runly_private.mailbox_of(address text) returns text
language sql immutable set search_path = '' as $$
  select case when split_part(lower(address), '@', 2) in ('gmail.com', 'googlemail.com')
    then replace(split_part(split_part(lower(address), '@', 1), '+', 1), '.', '') || '@gmail.com'
    else split_part(split_part(lower(address), '@', 1), '+', 1) || '@' || split_part(lower(address), '@', 2) end
$$;
update runly_private.waitlist set mailbox = runly_private.mailbox_of(email) where mailbox is null;
alter table runly_private.waitlist alter column mailbox set not null;

create or replace function public.waitlist_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'admin', exists (select 1 from runly_private.waitlist_admins a where a.email = runly_private.confirmed_email()),
    'entry', (
      select jsonb_build_object(
        'name', w.name,
        'number', w.position,
        'ahead', (select count(*) from runly_private.waitlist x where x.approved_at is null
          and (x.invites > w.invites or (x.invites = w.invites and x.position < w.position))),
        'invite_code', w.invite_code,
        'invites', w.invites,
        'joined_at', w.joined_at,
        'approved', w.approved_at is not null)
      from runly_private.waitlist w where w.user_id = auth.uid()))
$$;

create function runly_private.clean_name(raw text) returns text
language plpgsql immutable set search_path = '' as $$
declare clean text := btrim(regexp_replace(raw, '\s+', ' ', 'g'));
begin
  if clean is null or char_length(clean) not between 1 and 60 or clean ~ '[[:cntrl:]<>@]' or clean ~* '(https?:|www\.)' then
    raise exception 'Enter a name without links or symbols like @.' using errcode = '22023';
  end if;
  return clean;
end $$;

create function public.waitlist_rename(display_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update runly_private.waitlist set name = runly_private.clean_name(display_name) where user_id = auth.uid();
  return public.waitlist_me();
end $$;

drop function public.waitlist_join(text, text);
create function public.waitlist_join(display_name text, agreed_version text, invite text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who text := runly_private.confirmed_email();
  clean text := runly_private.clean_name(display_name);
  friend uuid;
  added uuid;
begin
  if who is null then
    raise exception 'Confirm your email first.' using errcode = '42501';
  end if;
  if agreed_version is null or agreed_version !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Agree to the terms first.' using errcode = '22023';
  end if;
  -- Checked first so a repeat visit does not use up a number.
  if not exists (select 1 from runly_private.waitlist where user_id = auth.uid()) then
    -- A wrong or missing code never stops anyone from joining.
    select w.user_id into friend from runly_private.waitlist w
    where w.invite_code = lower(btrim(invite))
      and not exists (select 1 from runly_private.waitlist x where x.mailbox = runly_private.mailbox_of(who));
    insert into runly_private.waitlist (user_id, email, name, policy_version, mailbox, invited_by)
    values (auth.uid(), who, clean, agreed_version, runly_private.mailbox_of(who), friend)
    on conflict (user_id) do nothing returning user_id into added;
    if added is not null and friend is not null then
      update runly_private.waitlist set invites = invites + 1 where user_id = friend;
      update public.waitlist_state set access_revision = access_revision + 1 where id;
    end if;
  end if;
  return public.waitlist_me();
end $$;

-- A friend who leaves no longer counts, so joining and leaving again gains nothing.
create or replace function public.waitlist_leave() returns void
language plpgsql security definer set search_path = '' as $$
declare friend uuid;
begin
  delete from runly_private.waitlist_mail where user_id = auth.uid();
  delete from runly_private.waitlist where user_id = auth.uid() returning invited_by into friend;
  if friend is null then return; end if;
  update runly_private.waitlist set invites = greatest(0, invites - 1) where user_id = friend;
  update public.waitlist_state set access_revision = access_revision + 1 where id;
end $$;

create or replace function public.waitlist_admin_people(find text default '', show text default 'all', skip integer default 0)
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
          'number', p.position, 'name', p.name, 'email', p.email, 'invites', p.invites,
          'joined_at', p.joined_at, 'approved_at', p.approved_at,
          'mailed_at', (select max(m.sent_at) from runly_private.waitlist_mail m where m.user_id = p.user_id)
        ) order by p.invites desc, p.position)
        from (select * from matching order by invites desc, position limit 50 offset greatest(0, skip)) p), '[]'::jsonb)));
end $$;

create or replace function public.waitlist_admin_next(amount integer) returns integer
language plpgsql security definer set search_path = '' as $$
begin
  perform runly_private.require_waitlist_admin();
  if amount is null or amount not between 1 and 500 then
    raise exception 'Choose between 1 and 500 people.' using errcode = '22023';
  end if;
  if not exists (select 1 from runly_private.waitlist where approved_at is null) then return 0; end if;
  return public.waitlist_admin_access(array(
    select position from runly_private.waitlist where approved_at is null
    order by invites desc, position limit amount), true);
end $$;

revoke execute on function runly_private.mailbox_of(text), runly_private.clean_name(text) from public, anon, authenticated;
revoke execute on function public.waitlist_join(text, text, text), public.waitlist_rename(text) from public, anon, authenticated;
grant execute on function public.waitlist_join(text, text, text), public.waitlist_rename(text) to authenticated;
