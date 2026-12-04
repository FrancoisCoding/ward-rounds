BEGIN;

GRANT UPDATE (title) ON public.study_sources TO authenticated;

COMMIT;
