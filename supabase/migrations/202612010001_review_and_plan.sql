BEGIN;

ALTER TABLE public.quiz_attempts
  ADD COLUMN shuffle_choices boolean NOT NULL DEFAULT false,
  ADD COLUMN question_paused_at timestamptz,
  ADD CONSTRAINT quiz_attempt_pause CHECK (question_paused_at IS NULL OR (
    timed AND question_started_at IS NOT NULL AND completed_at IS NULL
  ));
ALTER TABLE public.quiz_attempts ALTER COLUMN shuffle_choices SET DEFAULT true;
ALTER TABLE public.quiz_attempts
  DROP CONSTRAINT quiz_attempt_results,
  ADD CONSTRAINT quiz_attempt_results CHECK (
    (completed_at IS NULL AND score IS NULL AND points_total IS NULL)
    OR (completed_at IS NOT NULL AND jsonb_array_length(answers) = question_count
      AND (
        (scoring_version = 0 AND points_total IS NULL)
        OR (scoring_version = 1 AND (
          (points_total IS NULL AND (NOT timed OR score IS NULL))
          OR (points_total IS NOT NULL AND score IS NOT NULL)
        ))
      ))
  );

ALTER TABLE public.study_sets ADD COLUMN exam_date date;

CREATE TABLE public.quiz_highlights (
  owner_id uuid NOT NULL,
  quiz_id uuid NOT NULL,
  question_id text NOT NULL CHECK (length(question_id) BETWEEN 1 AND 80),
  excerpt text NOT NULL CHECK (length(excerpt) BETWEEN 1 AND 500),
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, quiz_id, question_id, slot),
  PRIMARY KEY (owner_id, quiz_id, question_id, excerpt),
  FOREIGN KEY (quiz_id, owner_id) REFERENCES public.quiz_generation_jobs (id, owner_id)
    ON DELETE CASCADE
);
ALTER TABLE public.quiz_highlights ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.quiz_highlights FROM public, anon, authenticated;

COMMIT;
