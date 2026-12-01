BEGIN;

ALTER TABLE public.quiz_attempts
  ADD COLUMN quiz_revision integer NOT NULL DEFAULT 0 CHECK (quiz_revision >= 0);

CREATE FUNCTION public.pin_quiz_attempt_revision() RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  SELECT current_revision INTO STRICT NEW.quiz_revision
  FROM public.quiz_generation_jobs
  WHERE id = NEW.quiz_id AND owner_id = NEW.owner_id
  FOR SHARE;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.pin_quiz_attempt_revision() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER pin_quiz_attempt_revision BEFORE INSERT ON public.quiz_attempts
FOR EACH ROW EXECUTE FUNCTION public.pin_quiz_attempt_revision();

COMMIT;
