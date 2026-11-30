begin;

alter table public.study_source_sections add column has_text boolean generated always as
  (body is not null and length(btrim(body)) > 0) stored;

create or replace function public.enqueue_quiz_generation(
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

  select count(*), count(*) filter (where id = any(selected_ids))
  into current_count, accepted_count from public.study_sources
  where study_set_id = set_id and owner_id = student_id and is_selected;
  if accepted_count <> cardinality(selected_ids) or current_count <> accepted_count then
    raise exception 'Source selection changed' using errcode = '22023';
  end if;
  if not exists (select 1 from public.study_source_sections
    where source_id = any(selected_ids) and owner_id = student_id and has_text)
  then
    raise exception 'No extracted text' using errcode = '22000';
  end if;
  if (select count(*) from public.quiz_generation_jobs where owner_id = student_id
    and status in ('queued', 'processing')) >= 3
  then
    raise exception 'Too many active requests' using errcode = '54000';
  end if;

  insert into public.quiz_generation_jobs
    (id, owner_id, study_set_id, difficulty, source_ids, storage_tokens)
  values (request_id, student_id, set_id, quiz_difficulty, selected_ids, '{}');
  insert into public.quiz_generation_requests (request_id, owner_id, study_set_id, job_id)
  values (request_id, student_id, set_id, request_id);
  return request_id;
end;
$$;

commit;
