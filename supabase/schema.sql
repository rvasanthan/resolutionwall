-- The Great Wall of Vinaygam Brothers — Supabase schema
-- Paste this whole file into Supabase Dashboard → SQL Editor → Run.
-- Safe to re-run: it drops and recreates the app's own objects.

-- ───────────────────────── private config ─────────────────────────
create table if not exists public.private_config (
  key text primary key,
  value text not null
);
alter table public.private_config enable row level security; -- no policies: unreadable from the app

-- ⚠️ Put the admin's email here before running (keep it out of git if the repo is public).
insert into public.private_config (key, value)
values ('admin_email', 'CHANGE_ME@example.com')
on conflict (key) do update set value = excluded.value;

create or replace function public.admin_email() returns text
language sql stable security definer set search_path = public as $$
  select lower(value) from public.private_config where key = 'admin_email'
$$;

-- ───────────────────────── tables ─────────────────────────
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  signup_open boolean not null default true
);
insert into public.app_settings (id) values (1) on conflict do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text not null,
  display_name text not null,
  note_color text not null default '#ffe66d',
  watermark text not null default '',
  watermark_style text not null default 'diagonal' check (watermark_style in ('diagonal','stamp','signature')),
  is_admin boolean not null default false,
  is_approver boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.walls (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null default '📌',
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  wall_id uuid not null references public.walls on delete cascade,
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  brief text not null check (char_length(brief) between 1 and 80),
  description text not null default '' check (char_length(description) <= 1000),
  deadline timestamptz not null,
  close_by timestamptz not null,
  status text not null default 'active' check (status in ('active','approved','closed')),
  x real not null default 50,
  y real not null default 50,
  tilt real not null default 0,
  extensions int not null default 0,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table if not exists public.task_requests (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks on delete cascade,
  kind text not null check (kind in ('complete','extend')),
  requested_by uuid not null references public.profiles on delete cascade,
  new_deadline timestamptz,
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references public.profiles,
  decision_note text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null default 'comment' check (kind in ('comment','roast','cheer')),
  body text not null default '' check (char_length(body) <= 500),
  sticker text,
  gif_url text check (gif_url is null or gif_url ~ '^https://'),
  created_at timestamptz not null default now()
);

-- ───────────────────────── sign-up window ─────────────────────────
-- Blocks every new account while the admin has the window closed (the admin can always sign up).
create or replace function public.guard_signup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) <> public.admin_email()
     and not (select signup_open from public.app_settings where id = 1) then
    raise exception 'SIGNUP_CLOSED: the sign-up window is closed';
  end if;
  return new;
end $$;

drop trigger if exists guard_signup on auth.users;
create trigger guard_signup before insert on auth.users
  for each row execute function public.guard_signup();

-- Creates the profile from the sign-up form (color + watermark travel in user metadata).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  admin boolean := lower(new.email) = public.admin_email();
  style text := coalesce(m->>'watermark_style', 'diagonal');
begin
  if style not in ('diagonal','stamp','signature') then style := 'diagonal'; end if;
  insert into public.profiles (id, email, display_name, note_color, watermark, watermark_style, is_admin, is_approver)
  values (
    new.id,
    lower(new.email),
    left(coalesce(nullif(m->>'display_name',''), split_part(new.email,'@',1)), 40),
    coalesce(nullif(m->>'note_color',''), '#ffe66d'),
    left(coalesce(nullif(m->>'watermark',''), m->>'display_name', ''), 40),
    style,
    admin,
    admin
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.me_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.can_decide(t public.tasks) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and (p.is_admin or (p.is_approver and t.owner_id <> p.id))
  )
$$;

-- ───────────────────────── RPCs (all privileged changes) ─────────────────────────
create or replace function public.set_signup_open(open boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.me_is_admin() then raise exception 'Only the admin can do that.'; end if;
  update public.app_settings set signup_open = open where id = 1;
end $$;

create or replace function public.set_approver(user_id uuid, approver boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.me_is_admin() then raise exception 'Only the admin can do that.'; end if;
  update public.profiles set is_approver = approver where id = user_id;
end $$;

create or replace function public.request_task(p_task uuid, p_kind text, p_new_deadline timestamptz, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null then raise exception 'That sticky note fell off the wall.'; end if;
  if t.owner_id <> auth.uid() then raise exception 'Only the owner can ask for that.'; end if;
  if t.status <> 'active' then raise exception 'This note is already signed off.'; end if;
  if p_kind = 'extend' and (p_new_deadline is null or p_new_deadline <= t.deadline) then
    raise exception 'The new deadline must be later than the current one.';
  end if;
  if exists (select 1 from public.task_requests where task_id = p_task and kind = p_kind and status = 'pending') then
    raise exception 'Already waiting for an approver on this one.';
  end if;
  insert into public.task_requests (task_id, kind, requested_by, new_deadline, note)
  values (p_task, p_kind, auth.uid(), case when p_kind = 'extend' then p_new_deadline end, left(coalesce(p_note,''), 500));
end $$;

create or replace function public.decide_request(p_request uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare r public.task_requests; t public.tasks;
begin
  select * into r from public.task_requests where id = p_request for update;
  if r.id is null or r.status <> 'pending' then raise exception 'That request was already decided.'; end if;
  select * into t from public.tasks where id = r.task_id for update;
  if not public.can_decide(t) then raise exception 'Only an approver (not the owner) can decide this.'; end if;

  update public.task_requests
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = auth.uid(), decision_note = left(coalesce(p_note,''), 500), decided_at = now()
   where id = r.id;

  if p_approve and r.kind = 'complete' then
    update public.tasks set status = 'approved' where id = t.id;
  elsif p_approve and r.kind = 'extend' then
    update public.tasks
       set deadline = r.new_deadline,
           close_by = greatest(close_by, r.new_deadline),
           extensions = extensions + 1
     where id = t.id;
  end if;
end $$;

create or replace function public.peel_task(p_task uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = p_task;
  if t.id is null then raise exception 'That sticky note fell off the wall.'; end if;
  if t.owner_id <> auth.uid() and not public.me_is_admin() then raise exception 'Only the owner can peel this note.'; end if;
  if t.status <> 'approved' then raise exception 'An approver has to sign it off first.'; end if;
  update public.tasks set status = 'closed', closed_at = now() where id = p_task;
end $$;

revoke execute on all functions in schema public from anon;
grant execute on function public.set_signup_open, public.set_approver, public.request_task,
  public.decide_request, public.peel_task to authenticated;

-- ───────────────────────── row level security ─────────────────────────
alter table public.app_settings  enable row level security;
alter table public.profiles      enable row level security;
alter table public.walls         enable row level security;
alter table public.tasks         enable row level security;
alter table public.task_requests enable row level security;
alter table public.comments      enable row level security;

drop policy if exists "read settings" on public.app_settings;
create policy "read settings" on public.app_settings for select to anon, authenticated using (true);

drop policy if exists "read profiles" on public.profiles;
create policy "read profiles" on public.profiles for select to authenticated using (true);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "read walls" on public.walls;
create policy "read walls" on public.walls for select to authenticated using (true);
drop policy if exists "create walls" on public.walls;
create policy "create walls" on public.walls for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "read tasks" on public.tasks;
create policy "read tasks" on public.tasks for select to authenticated using (true);
drop policy if exists "create tasks" on public.tasks;
create policy "create tasks" on public.tasks for insert to authenticated
  with check (owner_id = auth.uid() and status = 'active' and extensions = 0 and close_by >= deadline);
drop policy if exists "move tasks" on public.tasks;
create policy "move tasks" on public.tasks for update to authenticated using (true) with check (true);

drop policy if exists "read requests" on public.task_requests;
create policy "read requests" on public.task_requests for select to authenticated using (true);

drop policy if exists "read comments" on public.comments;
create policy "read comments" on public.comments for select to authenticated using (true);
drop policy if exists "write comments" on public.comments;
create policy "write comments" on public.comments for insert to authenticated with check (author_id = auth.uid());

-- Column-level limits: people may only move notes and edit their own look; everything else goes through the RPCs.
revoke update on public.profiles from authenticated, anon;
grant update (display_name, note_color, watermark, watermark_style) on public.profiles to authenticated;
revoke update on public.tasks from authenticated, anon;
grant update (x, y, tilt) on public.tasks to authenticated;
revoke insert on public.tasks from anon;
revoke insert, update, delete on public.app_settings, public.task_requests from authenticated, anon;

-- ───────────────────────── realtime ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['app_settings','profiles','walls','tasks','task_requests','comments'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
