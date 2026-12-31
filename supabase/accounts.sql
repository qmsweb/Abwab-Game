-- حساب المضيف والأبواب الشخصية
create table if not exists public.abwab_accounts (
  username text primary key,
  pass_hash text not null,
  can_host boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.abwab_accounts enable row level security;

create table if not exists public.abwab_account_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null references public.abwab_accounts(username) on delete cascade,
  bound_at timestamptz not null default now()
);
alter table public.abwab_account_sessions enable row level security;

create table if not exists public.abwab_personal_doors (
  id text primary key,
  owner text not null references public.abwab_accounts(username) on delete cascade,
  name text not null,
  description text not null default '',
  icon text not null default 'general',
  levels jsonb not null default '[100,200,300,400]'::jsonb,
  created_at timestamptz not null default now()
);
alter table public.abwab_personal_doors enable row level security;

create table if not exists public.abwab_personal_questions (
  id text primary key,
  door_id text not null references public.abwab_personal_doors(id) on delete cascade,
  difficulty int not null check (difficulty between 1 and 4),
  type text not null default 'text',
  question text not null,
  answer text not null,
  hint text,
  images jsonb
);
alter table public.abwab_personal_questions enable row level security;

create or replace function public.abwab_account_username()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select s.username from public.abwab_account_sessions s where s.user_id = auth.uid();
$$;

create or replace function public.abwab_can_host()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.abwab_account_sessions s
    join public.abwab_accounts a on a.username = s.username
    where s.user_id = auth.uid() and a.can_host
  );
$$;

create or replace function public.abwab_account_login(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_name text := lower(btrim(coalesce(p_username, '')));
  v_acc public.abwab_accounts;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if char_length(v_name) = 0 then raise exception 'LOGIN_FAILED'; end if;
  select * into v_acc from public.abwab_accounts where username = v_name;
  if not found or v_acc.pass_hash <> extensions.crypt(coalesce(p_password, ''), v_acc.pass_hash) then
    raise exception 'LOGIN_FAILED';
  end if;
  insert into public.abwab_account_sessions (user_id, username)
  values (v_uid, v_name)
  on conflict (user_id) do update set username = excluded.username, bound_at = now();
  return jsonb_build_object('username', v_acc.username, 'can_host', v_acc.can_host);
end;
$$;

create or replace function public.abwab_account_logout()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then return false; end if;
  delete from public.abwab_account_sessions where user_id = auth.uid();
  return true;
end;
$$;

create or replace function public.abwab_account_me()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object('username', a.username, 'can_host', a.can_host)
  from public.abwab_account_sessions s
  join public.abwab_accounts a on a.username = s.username
  where s.user_id = auth.uid();
$$;

create or replace function public.abwab_my_doors()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_username text := public.abwab_account_username();
begin
  if v_username is null then raise exception 'ACCOUNT_REQUIRED'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', d.id,
      'name', d.name,
      'desc', d.description,
      'icon', d.icon,
      'levels', d.levels,
      'bank', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', q.id,
          'difficulty', q.difficulty,
          'type', q.type,
          'question', q.question,
          'answer', q.answer,
          'hint', q.hint
        ) order by q.id)
        from public.abwab_personal_questions q
        where q.door_id = d.id
      ), '[]'::jsonb)
    ) order by d.created_at)
    from public.abwab_personal_doors d
    where d.owner = v_username
  ), '[]'::jsonb);
end;
$$;

create or replace function public.abwab_room_questions(p_room uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.abwab_is_member(p_room) then raise exception 'NOT_MEMBER'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', q.id,
      'door_id', q.door_id,
      'difficulty', q.difficulty,
      'type', q.type,
      'question', q.question,
      'answer', q.answer,
      'hint', q.hint
    ))
    from public.abwab_personal_questions q
    where q.id in (select b.question_id from public.abwab_board b where b.room_id = p_room)
  ), '[]'::jsonb);
end;
$$;

create or replace function public.abwab_room_doors(p_room uuid) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.abwab_is_member(p_room) then raise exception 'NOT_MEMBER'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'desc', d.description, 'icon', d.icon, 'levels', d.levels))
    from public.abwab_personal_doors d
    where d.id in (select distinct b.door_id from public.abwab_board b where b.room_id = p_room)
  ), '[]'::jsonb);
end;
$$;
