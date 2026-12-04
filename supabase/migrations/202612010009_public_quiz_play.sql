BEGIN;
CREATE TABLE public.public_quiz_runs (
  id uuid PRIMARY KEY,
  quiz_id uuid NOT NULL REFERENCES public.quiz_generation_jobs(id) ON DELETE CASCADE,
  publication_id integer NOT NULL REFERENCES public.quiz_publications(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  actor_hash text NOT NULL,
  quiz jsonb NOT NULL,
  timed boolean NOT NULL,
  cursor integer NOT NULL DEFAULT 0,
  answers jsonb NOT NULL DEFAULT '[]',
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  question_started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 day')
);
CREATE INDEX public_quiz_runs_actor ON public.public_quiz_runs(actor_hash, quiz_id, started_at DESC);
ALTER TABLE public.public_quiz_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.public_quiz_runs FROM PUBLIC, anon, authenticated;
COMMIT;
