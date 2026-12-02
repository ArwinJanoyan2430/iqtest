-- Run this file in the Supabase SQL Editor.

create table if not exists public.assessment_sessions (
  session_id uuid primary key,
  participant_id text not null check (char_length(trim(participant_id)) > 0),
  mode text not null check (mode in ('timed', 'untimed')),
  status text not null default 'in_progress' check (status in ('in_progress', 'complete')),
  score integer,
  total_questions integer not null default 80 check (total_questions > 0),
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists assessment_sessions_mode_status_idx
  on public.assessment_sessions (mode, status);

create index if not exists assessment_sessions_participant_idx
  on public.assessment_sessions (participant_id, started_at desc);

alter table public.assessment_sessions enable row level security;

grant select on table public.assessment_sessions to authenticated;
grant delete on table public.assessment_sessions to authenticated;

drop policy if exists "Authenticated admins can read assessment sessions" on public.assessment_sessions;
create policy "Authenticated admins can read assessment sessions"
  on public.assessment_sessions for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Authenticated admins can delete assessment sessions" on public.assessment_sessions;
create policy "Authenticated admins can delete assessment sessions"
  on public.assessment_sessions for delete to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

create or replace function public.start_assessment(
  p_session_id uuid,
  p_participant_id text,
  p_mode text,
  p_total_questions integer default 80
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_mode not in ('timed', 'untimed') then
    raise exception 'Invalid assessment mode';
  end if;
  if trim(p_participant_id) !~ '^[0-9]{4,7}$' then
    raise exception 'Participant ID must contain 4 to 7 digits';
  end if;
  if p_total_questions < 1 then
    raise exception 'Total question count must be positive';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(trim(p_participant_id), 0));

  if exists (
    select 1
    from public.assessment_sessions
    where participant_id = trim(p_participant_id)
  ) then
    raise exception 'This ID has already been used';
  end if;

  insert into public.assessment_sessions (session_id, participant_id, mode, total_questions)
  values (p_session_id, trim(p_participant_id), p_mode, p_total_questions);
end;
$$;

create or replace function public.save_assessment_progress(
  p_session_id uuid,
  p_answers jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_answers) <> 'array' then
    raise exception 'Answers must be a JSON array';
  end if;

  update public.assessment_sessions
  set answers = p_answers, updated_at = now()
  where session_id = p_session_id and status = 'in_progress';

  if not found then
    raise exception 'Assessment session was not found or is already complete';
  end if;
end;
$$;

create or replace function public.get_assessment_progress(p_session_id uuid)
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'session_id', session_id,
    'participant_id', participant_id,
    'mode', mode,
    'status', status,
    'answers', answers,
    'total_questions', total_questions
  )
  from public.assessment_sessions
  where session_id = p_session_id
  limit 1;
$$;

create or replace function public.submit_assessment(
  p_session_id uuid,
  p_answers jsonb,
  p_score integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(p_answers) <> 'array' then
    raise exception 'Answers must be a JSON array';
  end if;
  if p_score < 0 then
    raise exception 'Score cannot be negative';
  end if;

  update public.assessment_sessions
  set answers = p_answers,
      score = p_score,
      status = 'complete',
      submitted_at = now(),
      updated_at = now()
  where session_id = p_session_id and status = 'in_progress';

  if not found then
    raise exception 'Assessment session was not found or is already complete';
  end if;
end;
$$;

revoke all on function public.start_assessment(uuid, text, text, integer) from public;
revoke all on function public.save_assessment_progress(uuid, jsonb) from public;
revoke all on function public.get_assessment_progress(uuid) from public;
revoke all on function public.submit_assessment(uuid, jsonb, integer) from public;
grant execute on function public.start_assessment(uuid, text, text, integer) to anon, authenticated;
grant execute on function public.save_assessment_progress(uuid, jsonb) to anon, authenticated;
grant execute on function public.get_assessment_progress(uuid) to anon, authenticated;
grant execute on function public.submit_assessment(uuid, jsonb, integer) to anon, authenticated;
