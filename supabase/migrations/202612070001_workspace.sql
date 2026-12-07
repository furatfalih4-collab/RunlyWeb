-- Deployment schema for Supabase/Postgres. The current SQLite store is retained;
-- applying this migration does not copy or switch existing application data.
begin;
create schema if not exists runly_private;
revoke all on schema runly_private from public, anon, authenticated;
create table public.runly_projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 name text not null check(length(name) between 1 and 100), description text not null default '',
 archived boolean not null default false, standalone boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.runly_members(project_id uuid references public.runly_projects on delete cascade,user_id uuid references auth.users,role text not null check(role in ('viewer','editor')),primary key(project_id,user_id));
create table public.runly_chats(id uuid primary key default gen_random_uuid(),project_id uuid not null references public.runly_projects on delete cascade,owner_id uuid not null references auth.users,name text not null check(length(name) between 1 and 100),archived boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table public.runly_messages(id uuid primary key default gen_random_uuid(),chat_id uuid not null references public.runly_chats on delete cascade,role text not null check(role in ('user','assistant')),content text not null,created_at timestamptz not null default now());
create table public.runly_files(project_id uuid references public.runly_projects on delete cascade,path text not null,content text not null check(length(content)<=200000),updated_at timestamptz not null default now(),primary key(project_id,path));
create table public.runly_runs(id uuid primary key default gen_random_uuid(),chat_id uuid not null references public.runly_chats on delete cascade,user_id uuid not null references auth.users,status text not null,prompt text not null,created_at timestamptz not null default now());
create table public.runly_run_events(id bigint generated always as identity primary key,run_id uuid not null references public.runly_runs on delete cascade,type text not null,payload jsonb not null default '{}',created_at timestamptz not null default now());
create table public.runly_plugin_preferences(user_id uuid references auth.users,plugin_id text not null,enabled boolean not null default false,primary key(user_id,plugin_id));
-- Tokens and admin grants never live in public-readable tables.
create table runly_private.connections(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users,provider text not null,encrypted_tokens text not null,expires_at timestamptz);
create table runly_private.admins(user_id uuid primary key references auth.users,granted_at timestamptz not null default now());
alter table runly_private.connections enable row level security;
alter table runly_private.admins enable row level security;
create function runly_private.project_access(project uuid,writing boolean default false) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.runly_projects p where p.id=project and p.owner_id=(select auth.uid())) or exists(select 1 from public.runly_members m where m.project_id=project and m.user_id=(select auth.uid()) and (not writing or m.role='editor'));
$$;
revoke all on function runly_private.project_access(uuid,boolean) from public;
grant usage on schema runly_private to authenticated;
grant execute on function runly_private.project_access(uuid,boolean) to authenticated;
alter table public.runly_projects enable row level security;
alter table public.runly_members enable row level security;
alter table public.runly_chats enable row level security;
alter table public.runly_messages enable row level security;
alter table public.runly_files enable row level security;
alter table public.runly_runs enable row level security;
alter table public.runly_run_events enable row level security;
alter table public.runly_plugin_preferences enable row level security;
create policy projects_read on public.runly_projects for select to authenticated using(runly_private.project_access(id));
create policy projects_create on public.runly_projects for insert to authenticated with check(owner_id=(select auth.uid()));
create policy projects_update on public.runly_projects for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy projects_delete on public.runly_projects for delete to authenticated using(owner_id=(select auth.uid()));
create policy members_read on public.runly_members for select to authenticated using(runly_private.project_access(project_id));
create policy members_manage on public.runly_members for all to authenticated using(exists(select 1 from public.runly_projects p where p.id=project_id and p.owner_id=(select auth.uid()))) with check(exists(select 1 from public.runly_projects p where p.id=project_id and p.owner_id=(select auth.uid())));
create policy chats_read on public.runly_chats for select to authenticated using(runly_private.project_access(project_id));
create policy chats_create on public.runly_chats for insert to authenticated with check(owner_id=(select auth.uid()) and runly_private.project_access(project_id,true));
-- Chat metadata mutation is server-mediated: clients cannot move a chat between projects.
create policy chats_delete on public.runly_chats for delete to authenticated using(owner_id=(select auth.uid()) and runly_private.project_access(project_id,true));
create policy messages_read on public.runly_messages for select to authenticated using(exists(select 1 from public.runly_chats c where c.id=chat_id and runly_private.project_access(c.project_id)));
create policy files_read on public.runly_files for select to authenticated using(runly_private.project_access(project_id));
create policy files_write on public.runly_files for all to authenticated using(runly_private.project_access(project_id,true)) with check(runly_private.project_access(project_id,true));
create policy runs_read on public.runly_runs for select to authenticated using(exists(select 1 from public.runly_chats c where c.id=chat_id and runly_private.project_access(c.project_id)));
create policy events_read on public.runly_run_events for select to authenticated using(exists(select 1 from public.runly_runs r join public.runly_chats c on c.id=r.chat_id where r.id=run_id and runly_private.project_access(c.project_id)));
create policy plugins_own on public.runly_plugin_preferences for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
-- No client writes to messages/runs/events: the backend verifies credits and tools.
revoke all on public.runly_projects,public.runly_members,public.runly_chats,public.runly_messages,public.runly_files,public.runly_runs,public.runly_run_events,public.runly_plugin_preferences from anon;
revoke all on runly_private.connections,runly_private.admins from anon,authenticated;
grant select,insert,update,delete on public.runly_projects,public.runly_members,public.runly_chats,public.runly_files,public.runly_plugin_preferences to authenticated;
grant select on public.runly_messages,public.runly_runs,public.runly_run_events to authenticated;
create index runly_chats_project on public.runly_chats(project_id,updated_at);
create index runly_messages_chat on public.runly_messages(chat_id,created_at);
create index runly_members_user on public.runly_members(user_id,project_id);
commit;
