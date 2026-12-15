import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';

/** Migrating takes far longer than restoring, so each schema is built once per test file. */
const snapshots = new Map();

export async function createStudyDatabase(includeQuiz = false, includeSavedPlay = false,
  includeUploads = false) {
  const key = [includeQuiz, includeSavedPlay, includeUploads].join();
  if (!snapshots.has(key)) {
    snapshots.set(key, migrate(includeQuiz, includeSavedPlay, includeUploads).then(async (source) => {
      const snapshot = await source.dumpDataDir('none');
      await source.close();
      return snapshot;
    }));
  }
  const database = new PGlite({ loadDataDir: await snapshots.get(key) });
  await database.waitReady;
  return database;
}

async function migrate(includeQuiz, includeSavedPlay, includeUploads) {
  const database = new PGlite();
  await database.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema storage;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    create table storage.buckets (
      id text primary key, name text, public boolean, file_size_limit integer,
      allowed_mime_types text[]
    );
    create table storage.objects (name text, bucket_id text);
    create function storage.foldername(name text) returns text[] language sql immutable
      as $$select string_to_array(name, '/')$$;
    grant usage on schema auth, storage to authenticated;
    grant select, insert, delete on storage.objects to authenticated;
    alter table storage.objects enable row level security;
  `);
  const migrations = new URL('../../supabase/migrations/', import.meta.url);
  const scripts = ['202611290001_study_sets.sql'];
  if (includeQuiz) scripts.push('202611300001_quiz_generation.sql');
  if (includeSavedPlay) scripts.push('202611300002_saved_ward_play.sql',
    '202611300003_ward_start_receipts.sql', '202611300004_solo_scoreboard.sql');
  if (includeUploads) scripts.push('202611300005_chunked_source_uploads.sql');
  if (includeQuiz) scripts.push('202611300006_text_quiz_sources.sql',
    '202611300007_quiz_history_actions.sql');
  if (includeSavedPlay) scripts.push('202611300008_ward_attempt_ranges.sql');
  if (includeQuiz) scripts.push('202611300009_retry_quiz_generation.sql');
  if (includeSavedPlay) scripts.push('202612010001_review_and_plan.sql');
  if (includeQuiz) scripts.push('202612010002_adaptive_rematches.sql');
  scripts.push('202612010003_private_slide_diagrams.sql', '202612010004_study_source_rename.sql');
  if (includeQuiz) scripts.push('202612010005_quiz_revisions.sql');
  if (includeSavedPlay) scripts.push('202612010006_pin_quiz_attempt_revisions.sql');
  if (includeQuiz) scripts.push('202612010007_quiz_publications.sql', '202612010008_quiz_discovery.sql');
  if (includeQuiz) scripts.push('202612010009_public_quiz_play.sql');
  if (includeQuiz) scripts.push('202612010010_quiz_creator_metadata.sql');
  if (includeQuiz) scripts.push('202612010011_public_quiz_likes.sql');
  if (includeQuiz) scripts.push('202612010012_public_quiz_comments.sql');
  if (includeQuiz) scripts.push('202612020001_public_leaderboards.sql');
  if (includeQuiz) scripts.push('202612020002_featured_quizzes.sql');
  if (includeQuiz) scripts.push('202612020003_quiz_moderation.sql');
  if (includeQuiz) scripts.push('202612020004_study_activities.sql');
  if (includeQuiz) scripts.push('202612030001_discovery_like_totals.sql');
  if (includeSavedPlay) scripts.push('202612030002_progress_history_index.sql');
  for (const script of scripts) {
    await database.exec(await readFile(new URL(script, migrations), 'utf8'));
  }
  return database;
}
