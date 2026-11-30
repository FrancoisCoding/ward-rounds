BEGIN;

DROP INDEX public.quiz_attempts_one_active_ward;
CREATE UNIQUE INDEX quiz_attempts_one_active_range
  ON public.quiz_attempts (quiz_id, question_start, question_count) WHERE completed_at IS NULL;

CREATE INDEX quiz_attempts_range_results
  ON public.quiz_attempts (
    owner_id, quiz_id, question_start, question_count, completed_at DESC, id
  )
  WHERE completed_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.open_quiz_attempt(
  request_id uuid, revision_id uuid, student_id uuid, round_index integer,
  round_start integer, round_count integer, has_timer boolean, scoring_rule smallint
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  saved_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(
    revision_id::text || ':' || round_start || ':' || round_count, 0
  ));
  SELECT receipt.attempt_id INTO saved_id FROM public.quiz_attempt_start_requests receipt
  JOIN public.quiz_attempts attempt ON attempt.id = receipt.attempt_id
  WHERE receipt.request_id = open_quiz_attempt.request_id AND attempt.owner_id = student_id
    AND attempt.quiz_id = revision_id;
  IF FOUND THEN RETURN saved_id; END IF;

  SELECT id INTO saved_id FROM public.quiz_attempts
  WHERE quiz_id = revision_id AND owner_id = student_id AND question_start = round_start
    AND question_count = round_count AND completed_at IS NULL;
  IF NOT FOUND THEN
    INSERT INTO public.quiz_attempts (quiz_id, owner_id, ward_index, question_start,
      question_count, timed, scoring_version)
    VALUES (revision_id, student_id, round_index, round_start, round_count, has_timer, scoring_rule)
    RETURNING id INTO saved_id;
  END IF;
  INSERT INTO public.quiz_attempt_start_requests (request_id, attempt_id)
  VALUES (request_id, saved_id);
  RETURN saved_id;
END;
$$;

COMMIT;
