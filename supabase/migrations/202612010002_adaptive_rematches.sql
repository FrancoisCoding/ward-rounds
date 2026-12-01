BEGIN;

ALTER TABLE public.quiz_generation_jobs
  ADD COLUMN practice_of uuid REFERENCES public.quiz_generation_jobs(id) ON DELETE SET NULL,
  ADD COLUMN adaptive_context jsonb;

COMMIT;
