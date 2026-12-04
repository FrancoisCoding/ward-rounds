BEGIN;
CREATE TABLE public.study_activities (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  study_set_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('scenario', 'vocabulary')),
  title text NOT NULL DEFAULT 'Preparing study activity',
  description text NOT NULL DEFAULT '',
  source_ids uuid[] NOT NULL,
  difficulty text NOT NULL CHECK (difficulty IN ('easy', 'medium', 'hard')),
  variants text[] NOT NULL,
  exclude_terms text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'cancelled')),
  payload jsonb,
  revision integer NOT NULL DEFAULT 0,
  attempts integer NOT NULL DEFAULT 0,
  batch_cursor integer NOT NULL DEFAULT 0,
  lease_id uuid,
  lease_expires_at timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, owner_id),
  FOREIGN KEY (study_set_id, owner_id) REFERENCES public.study_sets(id, owner_id) ON DELETE CASCADE
);
CREATE INDEX study_activities_owner ON public.study_activities(owner_id, study_set_id, created_at DESC);
CREATE INDEX study_activities_work ON public.study_activities(status, available_at);
CREATE TABLE public.scenario_attempts (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.study_activities(id) ON DELETE CASCADE,
  case_id uuid NOT NULL,
  snapshot jsonb NOT NULL,
  revision integer NOT NULL,
  answers jsonb NOT NULL DEFAULT '[]',
  timed boolean NOT NULL,
  started_at timestamptz NOT NULL DEFAULT now(),
  question_started_at timestamptz NOT NULL DEFAULT now(),
  elapsed_ms integer NOT NULL DEFAULT 0,
  paused_at timestamptz,
  completed_at timestamptz,
  FOREIGN KEY (activity_id, owner_id) REFERENCES public.study_activities(id, owner_id) ON DELETE CASCADE
);
CREATE INDEX scenario_attempts_owner ON public.scenario_attempts(owner_id, activity_id, started_at DESC);
CREATE TABLE public.vocabulary_preferences (
  owner_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  timezone text NOT NULL,
  new_limit integer NOT NULL CHECK (new_limit BETWEEN 0 AND 100)
);
CREATE TABLE public.vocabulary_cards (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.study_activities(id) ON DELETE CASCADE,
  note_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('basic', 'reverse', 'cloze')),
  front text NOT NULL,
  back text NOT NULL,
  revision integer NOT NULL DEFAULT 0,
  state_version integer NOT NULL DEFAULT 0,
  scheduler_version text NOT NULL DEFAULT 'ts-fsrs@6.0.1/FSRS-7/0.9/v1',
  schedule jsonb,
  due_at timestamptz NOT NULL DEFAULT now(),
  is_suspended boolean NOT NULL DEFAULT false,
  buried_day text,
  reveal_token uuid,
  revealed_version integer,
  UNIQUE(activity_id, note_id, kind),
  UNIQUE(id, owner_id, activity_id),
  FOREIGN KEY (activity_id, owner_id) REFERENCES public.study_activities(id, owner_id) ON DELETE CASCADE
);
CREATE INDEX vocabulary_cards_due ON public.vocabulary_cards(owner_id, due_at)
  WHERE NOT is_suspended;
CREATE TABLE public.vocabulary_reviews (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id uuid NOT NULL REFERENCES public.study_activities(id) ON DELETE CASCADE,
  card_id uuid NOT NULL REFERENCES public.vocabulary_cards(id) ON DELETE CASCADE,
  content_revision integer NOT NULL,
  token uuid NOT NULL,
  rating text NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
  was_new boolean NOT NULL,
  local_day text NOT NULL,
  scheduler_version text NOT NULL,
  prior_state jsonb,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (card_id, owner_id, activity_id)
    REFERENCES public.vocabulary_cards(id, owner_id, activity_id) ON DELETE CASCADE
);
CREATE INDEX vocabulary_reviews_day ON public.vocabulary_reviews(owner_id, local_day, was_new);
ALTER TABLE public.study_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vocabulary_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.study_activities, public.scenario_attempts, public.vocabulary_cards,
  public.vocabulary_reviews, public.vocabulary_preferences FROM PUBLIC, anon, authenticated;
COMMIT;
