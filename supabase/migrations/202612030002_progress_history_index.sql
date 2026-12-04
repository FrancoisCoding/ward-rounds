BEGIN;

CREATE INDEX quiz_attempts_scored_window
  ON public.quiz_attempts (owner_id,quiz_id,completed_at,id)
  WHERE completed_at IS NOT NULL AND score IS NOT NULL;

COMMIT;
