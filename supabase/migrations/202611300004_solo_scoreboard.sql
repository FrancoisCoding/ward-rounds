begin;

alter table public.quiz_attempts
  add column scoring_version smallint not null default 0 check (scoring_version in (0, 1)),
  add column question_started_at timestamptz,
  add column points_total integer check (points_total between 0 and 1000),
  drop constraint quiz_attempts_check2,
  add constraint quiz_attempt_results check (
    (completed_at is null and score is null and points_total is null)
    or (completed_at is not null and jsonb_array_length(answers) = question_count
      and (
        (scoring_version = 0 and points_total is null)
        or (scoring_version = 1 and ((score is null) = (points_total is null)))
      ))
  );
create index quiz_attempts_recent_results
  on public.quiz_attempts (owner_id, quiz_id, ward_index, completed_at desc, id)
  where completed_at is not null;

create function public.open_quiz_attempt(
  request_id uuid, revision_id uuid, student_id uuid, round_index integer,
  round_start integer, round_count integer, has_timer boolean, scoring_rule smallint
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
      question_count, timed, scoring_version)
    values (revision_id, student_id, round_index, round_start, round_count, has_timer, scoring_rule)
    returning id into saved_id;
  end if;
  insert into public.quiz_attempt_start_requests (request_id, attempt_id)
  values (request_id, saved_id);
  return saved_id;
end;
$$;

revoke execute on function public.open_quiz_attempt(uuid, uuid, uuid, integer, integer,
  integer, boolean, smallint) from public, anon, authenticated;

create or replace function public.open_quiz_attempt(
  request_id uuid, revision_id uuid, student_id uuid, round_index integer,
  round_start integer, round_count integer, has_timer boolean
) returns uuid
language sql
security invoker
set search_path = ''
as $$
  select public.open_quiz_attempt(
    request_id, revision_id, student_id, round_index, round_start, round_count, has_timer, 0::smallint
  );
$$;

commit;
