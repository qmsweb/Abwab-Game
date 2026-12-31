-- ============================================================
-- أبواب — وضع الغرف الفردي (Supabase)
-- الجداول كلها ببادئة abwab_ في schema public
-- كل الكتابة تتم عبر دوال RPC (security definer)؛ لا يملك العميل
-- سوى SELECT، فلا يمكن لأحد تغيير دوره أو دور غيره.
-- ============================================================

create table if not exists public.abwab_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_player uuid,
  door_ids text[] not null default '{}',
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  current_seat int,
  round_no int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create table if not exists public.abwab_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.abwab_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  seat int not null check (seat between 1 and 4),
  score int not null default 0,
  joined_at timestamptz not null default now(),
  unique (room_id, seat),
  unique (room_id, user_id)
);

create table if not exists public.abwab_board (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.abwab_rooms(id) on delete cascade,
  door_id text not null,
  level int not null check (level between 1 and 4),
  points int not null,
  seat int not null check (seat between 1 and 4),
  holder_seat int,
  passes int not null default 0,
  question_id text not null,
  state text not null default 'idle' check (state in ('idle', 'open', 'revealed', 'scored', 'skipped')),
  awarded boolean,
  opened_at timestamptz,
  deadline timestamptz,
  revealed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.abwab_board add column if not exists holder_seat int;
alter table public.abwab_board add column if not exists passes int not null default 0;

create table if not exists public.abwab_votes (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.abwab_rooms(id) on delete cascade,
  slot_id uuid not null references public.abwab_board(id) on delete cascade,
  voter_user uuid not null references auth.users(id) on delete cascade,
  voter_seat int not null,
  verdict boolean not null,
  created_at timestamptz not null default now(),
  unique (slot_id, voter_user)
);

create index if not exists abwab_players_room_idx on public.abwab_players (room_id);
create index if not exists abwab_board_room_idx on public.abwab_board (room_id, seat, state);
create index if not exists abwab_votes_slot_idx on public.abwab_votes (slot_id);
create index if not exists abwab_rooms_created_idx on public.abwab_rooms (created_at);

-- ============================================================
-- مساعدات
-- ============================================================

create or replace function public.abwab_is_member(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.abwab_players
    where room_id = p_room and user_id = auth.uid()
  );
$$;

create or replace function public.abwab_make_code()
returns text
language plpgsql
as $$
declare
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := '';
  i int;
begin
  for i in 1..6 loop
    code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
  end loop;
  return code;
end;
$$;

-- ============================================================
-- RPC: إنشاء غرفة (المُنشئ لاعب أول، دوره 1)
-- ============================================================

create or replace function public.abwab_create_room(
  p_name text,
  p_door_ids text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room public.abwab_rooms;
  v_player public.abwab_players;
  v_tries int := 0;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not public.abwab_can_host() then raise exception 'ACCOUNT_REQUIRED'; end if;
  p_name := left(btrim(coalesce(p_name, '')), 24);
  if char_length(p_name) < 1 then raise exception 'NAME_REQUIRED'; end if;

  -- تنظيف الغرف القديمة (أكثر من 6 ساعات)
  delete from public.abwab_rooms where created_at < now() - interval '6 hours';

  loop
    v_code := public.abwab_make_code();
    v_tries := v_tries + 1;
    begin
      insert into public.abwab_rooms (code, door_ids)
      values (v_code, coalesce(p_door_ids, '{}'))
      returning * into v_room;
      exit;
    exception when unique_violation then
      if v_tries > 30 then raise exception 'CODE_FAILED'; end if;
    end;
  end loop;

  insert into public.abwab_players (room_id, user_id, name, seat)
  values (v_room.id, v_uid, p_name, 1)
  returning * into v_player;

  update public.abwab_rooms set host_player = v_player.id where id = v_room.id returning * into v_room;

  return jsonb_build_object(
    'room', to_jsonb(v_room),
    'player', to_jsonb(v_player)
  );
end;
$$;

-- ============================================================
-- RPC: الانضمام برمز الغرفة (الدور = أول مقعد فارغ)
-- ============================================================

create or replace function public.abwab_join_room(
  p_code text,
  p_name text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.abwab_rooms;
  v_player public.abwab_players;
  v_count int;
  v_seat int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  p_name := left(btrim(coalesce(p_name, '')), 24);

  select * into v_room
  from public.abwab_rooms
  where code = upper(btrim(coalesce(p_code, '')))
  for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_player
  from public.abwab_players
  where room_id = v_room.id and user_id = v_uid;
  if found then
    return jsonb_build_object('room', to_jsonb(v_room), 'player', to_jsonb(v_player));
  end if;

  if v_room.status <> 'lobby' then raise exception 'ROOM_STARTED'; end if;
  if char_length(p_name) < 1 then raise exception 'NAME_REQUIRED'; end if;

  select count(*) into v_count from public.abwab_players where room_id = v_room.id;
  if v_count >= 4 then raise exception 'ROOM_FULL'; end if;

  select s into v_seat
  from generate_series(1, 4) s
  where s not in (select seat from public.abwab_players where room_id = v_room.id)
  order by s
  limit 1;

  insert into public.abwab_players (room_id, user_id, name, seat)
  values (v_room.id, v_uid, p_name, v_seat)
  returning * into v_player;

  return jsonb_build_object('room', to_jsonb(v_room), 'player', to_jsonb(v_player));
end;
$$;

-- ============================================================
-- RPC: بدء اللعبة (المضيف فقط) — اللوحة: N لاعبين × (2..8) أبواب × 4 مستويات
-- ============================================================

create or replace function public.abwab_start_game(
  p_room uuid,
  p_board jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.abwab_rooms;
  v_me public.abwab_players;
  v_players int;
  v_doors int;
  v_door_ids text[];
  v_item jsonb;
begin
  select * into v_room from public.abwab_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_me from public.abwab_players where room_id = p_room and user_id = v_uid;
  if not found or v_me.id <> v_room.host_player then raise exception 'HOST_ONLY'; end if;
  if not public.abwab_can_host() then raise exception 'ACCOUNT_REQUIRED'; end if;
  if v_room.status <> 'lobby' then raise exception 'ALREADY_STARTED'; end if;

  select count(*) into v_players from public.abwab_players where room_id = p_room;
  if v_players < 2 then raise exception 'NEED_TWO_PLAYERS'; end if;

  if jsonb_typeof(p_board) <> 'array' then
    raise exception 'BAD_BOARD';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_board) as x
    where nullif(btrim(coalesce(x->>'door_id', '')), '') is null
  ) then
    raise exception 'BAD_BOARD';
  end if;

  select coalesce(array_agg(distinct x->>'door_id'), '{}')
    into v_door_ids
  from jsonb_array_elements(p_board) as x;

  v_doors := coalesce(array_length(v_door_ids, 1), 0);

  if v_doors < 2 or v_doors > 8
     or jsonb_array_length(p_board) <> v_players * v_doors * 4 then
    raise exception 'BAD_BOARD';
  end if;

  delete from public.abwab_board where room_id = p_room;

  for v_item in select * from jsonb_array_elements(p_board) loop
    insert into public.abwab_board (room_id, door_id, level, points, seat, question_id)
    values (
      p_room,
      v_item->>'door_id',
      (v_item->>'level')::int,
      (v_item->>'points')::int,
      (v_item->>'seat')::int,
      v_item->>'question_id'
    );
  end loop;

  update public.abwab_players set score = 0 where room_id = p_room;
  update public.abwab_rooms
  set status = 'playing', started_at = now(), current_seat = 1, round_no = round_no + 1,
      door_ids = v_door_ids
  where id = p_room
  returning * into v_room;

  return jsonb_build_object('room', to_jsonb(v_room));
end;
$$;

-- ============================================================
-- RPC: فتح سؤال من اللوحة (لصاحب الدور في دوره فقط)
-- ============================================================

create or replace function public.abwab_open_slot(p_slot uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.abwab_board;
  v_room public.abwab_rooms;
  v_me public.abwab_players;
begin
  select * into v_slot from public.abwab_board where id = p_slot for update;
  if not found then raise exception 'SLOT_NOT_FOUND'; end if;

  select * into v_room from public.abwab_rooms where id = v_slot.room_id for update;
  if v_room.status <> 'playing' then raise exception 'NOT_PLAYING'; end if;

  select * into v_me from public.abwab_players
  where room_id = v_slot.room_id and user_id = v_uid;
  if not found then raise exception 'NOT_MEMBER'; end if;
  if v_me.seat <> v_slot.seat then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_room.current_seat <> v_slot.seat then raise exception 'NOT_YOUR_TURN'; end if;
  if v_slot.state <> 'idle' then raise exception 'SLOT_NOT_IDLE'; end if;

  if exists (
    select 1 from public.abwab_board
    where room_id = v_slot.room_id and state = 'open' and id <> p_slot
  ) then
    raise exception 'ANOTHER_OPEN';
  end if;

  update public.abwab_board
  set state = 'open', holder_seat = seat, passes = 0,
      opened_at = now(), deadline = now() + interval '20 seconds'
  where id = p_slot
  returning * into v_slot;

  return jsonb_build_object('slot', to_jsonb(v_slot), 'server_now', now());
end;
$$;

-- ============================================================
-- RPC: كشف الإجابة (لصاحب السؤال وحده، وبعد انتهاء العشرين ثانية)
-- ============================================================

create or replace function public.abwab_reveal_slot(p_slot uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.abwab_board;
  v_me public.abwab_players;
begin
  select * into v_slot from public.abwab_board where id = p_slot for update;
  if not found then raise exception 'SLOT_NOT_FOUND'; end if;

  select * into v_me from public.abwab_players
  where room_id = v_slot.room_id and user_id = v_uid;
  if not found then raise exception 'NOT_MEMBER'; end if;
  if v_me.seat <> v_slot.seat then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_slot.state <> 'open' then raise exception 'NOT_OPEN'; end if;
  if now() < v_slot.deadline then raise exception 'TOO_EARLY'; end if;

  update public.abwab_board
  set state = 'revealed', revealed_at = now()
  where id = p_slot
  returning * into v_slot;

  return jsonb_build_object('slot', to_jsonb(v_slot), 'server_now', now());
end;
$$;

-- ============================================================
-- RPC: تخطي الوقت (لصاحب السؤال الحالي فقط أثناء حالة open)
-- ============================================================

create or replace function public.abwab_skip_timer(p_slot uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.abwab_board;
  v_me public.abwab_players;
begin
  select * into v_slot from public.abwab_board where id = p_slot for update;
  if not found then raise exception 'SLOT_NOT_FOUND'; end if;

  select * into v_me from public.abwab_players
  where room_id = v_slot.room_id and user_id = v_uid;
  if not found then raise exception 'NOT_MEMBER'; end if;
  if v_me.seat <> v_slot.seat then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_slot.state <> 'open' then raise exception 'NOT_OPEN'; end if;

  update public.abwab_board
  set deadline = now()
  where id = p_slot
  returning * into v_slot;

  return jsonb_build_object('slot', to_jsonb(v_slot), 'server_now', now());
end;
$$;

drop function if exists public.abwab_cast_vote(uuid, boolean);

-- ============================================================
-- RPC: حكم صاحب السؤال (صحيح/خطأ) بعد كشف الإجابة
-- ============================================================

create or replace function public.abwab_judge(
  p_slot uuid,
  p_correct boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_slot public.abwab_board;
  v_room public.abwab_rooms;
  v_me public.abwab_players;
  v_players int;
  v_awarded boolean := coalesce(p_correct, false);
  v_next int := null;
  v_i int;
  v_s int;
begin
  select * into v_slot from public.abwab_board where id = p_slot for update;
  if not found then raise exception 'SLOT_NOT_FOUND'; end if;

  select * into v_room from public.abwab_rooms where id = v_slot.room_id for update;

  select * into v_me from public.abwab_players
  where room_id = v_slot.room_id and user_id = v_uid;
  if not found then raise exception 'NOT_MEMBER'; end if;
  if v_me.seat <> v_slot.seat then raise exception 'NOT_YOUR_SLOT'; end if;
  if v_slot.state <> 'revealed' then raise exception 'NOT_REVEALED'; end if;

  if v_awarded then
    update public.abwab_players
    set score = score + v_slot.points
    where room_id = v_slot.room_id and seat = v_slot.seat;
  end if;

  update public.abwab_board
  set state = 'scored', awarded = v_awarded
  where id = p_slot;

  select count(*) into v_players from public.abwab_players where room_id = v_slot.room_id;

  -- الدور التالي: أول مقعد بعد مقعد صاحب الخانة لديه خانة غير ملعوبة
  for v_i in 1..v_players loop
    v_s := ((v_slot.seat - 1 + v_i) % v_players) + 1;
    if exists (
      select 1 from public.abwab_board
      where room_id = v_slot.room_id and seat = v_s and state = 'idle'
    ) then
      v_next := v_s;
      exit;
    end if;
  end loop;

  if v_next is null then
    update public.abwab_rooms
    set status = 'finished', current_seat = null, finished_at = now()
    where id = v_slot.room_id
    returning * into v_room;
  else
    update public.abwab_rooms
    set current_seat = v_next
    where id = v_slot.room_id
    returning * into v_room;
  end if;

  return jsonb_build_object(
    'decided', true,
    'awarded', v_awarded,
    'room', to_jsonb(v_room)
  );
end;
$$;

-- ============================================================
-- RPC: إغلاق الغرفة (المضيف فقط) — لا تُبدَّل الأدوار
-- ============================================================

create or replace function public.abwab_close_room(p_room uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.abwab_rooms;
  v_me public.abwab_players;
begin
  select * into v_room from public.abwab_rooms where id = p_room for update;
  if not found then raise exception 'ROOM_NOT_FOUND'; end if;

  select * into v_me from public.abwab_players where room_id = p_room and user_id = v_uid;
  if not found then raise exception 'NOT_MEMBER'; end if;

  if v_me.id <> v_room.host_player then raise exception 'HOST_ONLY'; end if;

  if v_room.status = 'lobby' then
    delete from public.abwab_rooms where id = p_room;
    return jsonb_build_object('deleted', true);
  end if;

  update public.abwab_rooms
  set status = 'finished', current_seat = null, finished_at = coalesce(finished_at, now())
  where id = p_room
  returning * into v_room;

  return jsonb_build_object('room', to_jsonb(v_room));
end;
$$;

-- ============================================================
-- الصلاحيات: قراءة فقط للعميل، وكل الكتابة عبر الدوال أعلاه
-- ============================================================

revoke all on public.abwab_rooms, public.abwab_players, public.abwab_board, public.abwab_votes from anon, authenticated;
grant select on public.abwab_rooms, public.abwab_players, public.abwab_board, public.abwab_votes to authenticated;

revoke all on function public.abwab_is_member(uuid) from public, anon;
revoke all on function public.abwab_make_code() from public, anon;
revoke all on function public.abwab_create_room(text, text[]) from public, anon;
revoke all on function public.abwab_join_room(text, text) from public, anon;
revoke all on function public.abwab_start_game(uuid, jsonb) from public, anon;
revoke all on function public.abwab_open_slot(uuid) from public, anon;
revoke all on function public.abwab_reveal_slot(uuid) from public, anon;
revoke all on function public.abwab_skip_timer(uuid) from public, anon;
revoke all on function public.abwab_judge(uuid, boolean) from public, anon;
revoke all on function public.abwab_close_room(uuid) from public, anon;

grant execute on function public.abwab_is_member(uuid) to authenticated;
grant execute on function public.abwab_create_room(text, text[]) to authenticated;
grant execute on function public.abwab_join_room(text, text) to authenticated;
grant execute on function public.abwab_start_game(uuid, jsonb) to authenticated;
grant execute on function public.abwab_open_slot(uuid) to authenticated;
grant execute on function public.abwab_reveal_slot(uuid) to authenticated;
grant execute on function public.abwab_skip_timer(uuid) to authenticated;
grant execute on function public.abwab_judge(uuid, boolean) to authenticated;
grant execute on function public.abwab_close_room(uuid) to authenticated;

-- ============================================================
-- RLS: أعضاء الغرفة وحدهم يرون بياناتها
-- ============================================================

alter table public.abwab_rooms enable row level security;
alter table public.abwab_players enable row level security;
alter table public.abwab_board enable row level security;
alter table public.abwab_votes enable row level security;

drop policy if exists abwab_rooms_read on public.abwab_rooms;
create policy abwab_rooms_read on public.abwab_rooms
  for select to authenticated
  using (public.abwab_is_member(id));

drop policy if exists abwab_players_read on public.abwab_players;
create policy abwab_players_read on public.abwab_players
  for select to authenticated
  using (public.abwab_is_member(room_id));

drop policy if exists abwab_board_read on public.abwab_board;
create policy abwab_board_read on public.abwab_board
  for select to authenticated
  using (public.abwab_is_member(room_id));

drop policy if exists abwab_votes_read on public.abwab_votes;
create policy abwab_votes_read on public.abwab_votes
  for select to authenticated
  using (public.abwab_is_member(room_id));

-- ============================================================
-- Realtime
-- ============================================================

alter table public.abwab_rooms replica identity full;
alter table public.abwab_players replica identity full;
alter table public.abwab_board replica identity full;
alter table public.abwab_votes replica identity full;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'abwab_rooms') then
      alter publication supabase_realtime add table public.abwab_rooms;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'abwab_players') then
      alter publication supabase_realtime add table public.abwab_players;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'abwab_board') then
      alter publication supabase_realtime add table public.abwab_board;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'abwab_votes') then
      alter publication supabase_realtime add table public.abwab_votes;
    end if;
  end if;
end $$;

-- إعادة تحميل مخطط PostgREST ليظهر ما أضفناه فورًا
notify pgrst, 'reload schema';
