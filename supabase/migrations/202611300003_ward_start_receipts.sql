begin;

alter table public.quiz_attempts
  add column grading_token uuid,
  add column grading_expires_at timestamptz,
  add constraint quiz_attempt_grading_lease
    check ((grading_token is null) = (grading_expires_at is null));

create table public.quiz_attempt_start_requests (
  request_id uuid primary key,
  attempt_id uuid not null references public.quiz_attempts (id) on delete cascade
);
alter table public.quiz_attempt_start_requests enable row level security;
revoke all on public.quiz_attempt_start_requests from public, anon, authenticated;

create function public.open_quiz_attempt(
  request_id uuid, revision_id uuid, student_id uuid, round_index integer,
  round_start integer, round_count integer, has_timer boolean
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(revision_id::text || ':' || round_index, 0));
  select receipt.attempt_id into saved_id from public.quiz_attempt_start_requests receipt
  join public.quiz_attempts attempt on attempt.id = receipt.attempt_id
  where receipt.request_id = open_quiz_attempt.request_id and attempt.owner_id = student_id
    and attempt.quiz_id = revision_id and attempt.ward_index = round_index;
  if found then return saved_id; end if;

  select id into saved_id from public.quiz_attempts
  where quiz_id = revision_id and owner_id = student_id and ward_index = round_index
    and completed_at is null;
  if not found then
    insert into public.quiz_attempts (quiz_id, owner_id, ward_index, question_start,
      question_count, timed)
    values (revision_id, student_id, round_index, round_start, round_count, has_timer)
    returning id into saved_id;
  end if;
  insert into public.quiz_attempt_start_requests (request_id, attempt_id)
  values (request_id, saved_id);
  return saved_id;
end;
$$;

revoke execute on function public.open_quiz_attempt(uuid, uuid, uuid, integer, integer,
  integer, boolean) from public, anon, authenticated;

commit;
