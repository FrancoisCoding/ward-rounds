begin;

create table public.quiz_generation_jobs (
  id uuid primary key,
  owner_id uuid not null,
  study_set_id uuid not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  status text not null default 'queued'
    check (status in ('queued', 'processing', 'completed', 'failed')),
  source_ids uuid[] not null check (cardinality(source_ids) between 1 and 24),
  storage_tokens jsonb not null,
  attempts integer not null default 0,
  lease_id uuid,
  lease_expires_at timestamptz,
  available_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  error_message text,
  quiz jsonb,
  foreign key (study_set_id, owner_id) references public.study_sets (id, owner_id)
    on delete cascade
);

create unique index quiz_generation_one_active_set
  on public.quiz_generation_jobs (study_set_id)
  where status in ('queued', 'processing');
create index quiz_generation_queue
  on public.quiz_generation_jobs (available_at, created_at)
  where status in ('queued', 'processing');
create index quiz_generation_set_history
  on public.quiz_generation_jobs (study_set_id, owner_id, created_at desc);

alter table public.quiz_generation_jobs enable row level security;
revoke all on public.quiz_generation_jobs from public, anon, authenticated;
grant select (id, owner_id, study_set_id, difficulty, status, created_at, updated_at,
  error_message, quiz) on public.quiz_generation_jobs to authenticated;
create policy quiz_generation_owner on public.quiz_generation_jobs for select to authenticated
  using (owner_id = (select auth.uid()));

create table public.quiz_generation_requests (
  request_id uuid primary key,
  owner_id uuid not null,
  study_set_id uuid not null,
  job_id uuid not null references public.quiz_generation_jobs (id) on delete cascade
);
alter table public.quiz_generation_requests enable row level security;
revoke all on public.quiz_generation_requests from public, anon, authenticated;
grant select (request_id, study_set_id, job_id) on public.quiz_generation_requests to authenticated;
create policy quiz_generation_requests_owner on public.quiz_generation_requests
  for select to authenticated using (owner_id = (select auth.uid()));

create function public.enqueue_quiz_generation(
  request_id uuid, set_id uuid, quiz_difficulty text, selected_ids uuid[], tokens jsonb
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  student_id uuid := auth.uid();
  active_id uuid;
  accepted_count integer;
  current_count integer;
begin
  if student_id is null or not exists (
    select 1 from public.study_sets where id = set_id and owner_id = student_id
  ) then
    raise exception 'Study set not found' using errcode = 'P0002';
  end if;
  if request_id is null or quiz_difficulty is null
    or quiz_difficulty not in ('easy', 'medium', 'hard')
    or selected_ids is null or cardinality(selected_ids) not between 1 and 24
    or tokens is null or jsonb_typeof(tokens) <> 'object' or octet_length(tokens::text) > 48000
  then
    raise exception 'Invalid quiz request' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(student_id::text, 0));
  select alias.job_id into active_id from public.quiz_generation_requests alias
  where alias.request_id = enqueue_quiz_generation.request_id
    and alias.study_set_id = set_id and alias.owner_id = student_id;
  if found then return active_id; end if;
  select id into active_id from public.quiz_generation_jobs
  where study_set_id = set_id and owner_id = student_id and status in ('queued', 'processing');
  if found then
    insert into public.quiz_generation_requests (request_id, owner_id, study_set_id, job_id)
    values (request_id, student_id, set_id, active_id);
    return active_id;
  end if;

  select count(*), count(*) filter (where id = any(selected_ids) and (kind = 'text' or (
      length(tokens ->> id::text) between 40 and 1700
      and (tokens ->> id::text) ~ '^[A-Za-z0-9._-]+$'
    ))) into current_count, accepted_count
  from public.study_sources
  where study_set_id = set_id and owner_id = student_id and is_selected;
  if accepted_count <> cardinality(selected_ids) or current_count <> accepted_count then
    raise exception 'Source selection changed' using errcode = '22023';
  end if;
  if (select count(*) from public.quiz_generation_jobs where owner_id = student_id
    and status in ('queued', 'processing')) >= 3
  then
    raise exception 'Too many active requests' using errcode = '54000';
  end if;

  insert into public.quiz_generation_jobs
    (id, owner_id, study_set_id, difficulty, source_ids, storage_tokens)
  values (request_id, student_id, set_id, quiz_difficulty, selected_ids, tokens);
  insert into public.quiz_generation_requests (request_id, owner_id, study_set_id, job_id)
  values (request_id, student_id, set_id, request_id);
  return request_id;
end;
$$;

revoke execute on function public.enqueue_quiz_generation(uuid, uuid, text, uuid[], jsonb)
  from public, anon;
grant execute on function public.enqueue_quiz_generation(uuid, uuid, text, uuid[], jsonb)
  to authenticated;

commit;
