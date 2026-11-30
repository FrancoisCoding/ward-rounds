begin;

alter table public.quiz_generation_jobs
  add constraint quiz_generation_job_owner_key unique (id, owner_id);

create table public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null,
  owner_id uuid not null,
  ward_index integer not null check (ward_index between 0 and 79),
  question_start integer not null check (question_start between 0 and 79),
  question_count integer not null check (question_count between 1 and 5),
  cursor integer not null default 0 check (cursor >= 0),
  timed boolean not null,
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers) = 'array'),
  score double precision check (score between 0 and 100),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (quiz_id, owner_id) references public.quiz_generation_jobs (id, owner_id)
    on delete cascade,
  check (cursor < question_count and question_start + question_count <= 80),
  check (jsonb_array_length(answers) in (cursor, cursor + 1)),
  check ((completed_at is null and score is null)
    or (completed_at is not null and score is not null
      and jsonb_array_length(answers) = question_count))
);

create unique index quiz_attempts_one_active_ward
  on public.quiz_attempts (quiz_id, ward_index) where completed_at is null;
create index quiz_attempts_owner_history
  on public.quiz_attempts (owner_id, quiz_id, ward_index, started_at desc);

alter table public.quiz_attempts enable row level security;
revoke all on public.quiz_attempts from public, anon, authenticated;

commit;
