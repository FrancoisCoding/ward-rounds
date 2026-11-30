import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const student = '10000000-0000-4000-8000-000000000001';
const classmate = '10000000-0000-4000-8000-000000000002';
const set = '20000000-0000-4000-8000-000000000001';
const source = '20000000-0000-4000-8000-000000000002';
const otherSource = '20000000-0000-4000-8000-000000000003';

test('database keeps saved materials, source selection, and objects private', async (context) => {
  const database = new PGlite();
  context.after(() => database.close());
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
  const migration = new URL('../supabase/migrations/202611290001_study_sets.sql', import.meta.url);
  await database.exec(await readFile(migration, 'utf8'));
  await database.query('insert into auth.users values ($1), ($2)', [student, classmate]);
  await database.exec('set role authenticated');
  const signIn = (id) => database.query("select set_config('request.jwt.claim.sub', $1, false)", [
    id,
  ]);
  const saveSource = (id, sections) => database.query(
    'select public.save_study_source($1, $2, $3, $4, null, $5::jsonb)',
    [id, set, 'Lecture notes', 'text', JSON.stringify(sections)],
  );

  await signIn(student);
  await database.query('insert into study_sets (id, title) values ($1, $2)', [set, 'Exam one']);
  await saveSource(source, [
    { position: 1, label: 'Notes', body: 'Lecture objectives', status: 'ready' },
  ]);
  await assert.rejects(saveSource(otherSource, [
    { position: 0, label: 'Invalid', body: 'Invalid position', status: 'ready' },
  ]), { code: '23514' });
  const sources = await database.query('select id from study_sources');
  assert.deepEqual(sources.rows, [{ id: source }]);
  await database.query('update study_sources set is_selected = false where id = $1', [source]);
  const objectPath = `${student}/${source}`;
  await database.query("insert into storage.objects values ($1, 'study-materials')", [objectPath]);
  assert.deepEqual((await database.query('select name from storage.objects')).rows, [
    { name: objectPath },
  ]);

  await signIn(classmate);
  for (const table of ['study_sets', 'study_sources', 'study_source_sections', 'storage.objects']) {
    assert.deepEqual((await database.query(`select * from ${table}`)).rows, []);
  }
  await assert.rejects(saveSource(otherSource, [
    { position: 1, label: 'Notes', body: 'Unrelated notes', status: 'ready' },
  ]), { code: '23503' });
  await assert.rejects(database.query(
    "insert into storage.objects values ($1, 'study-materials')", [`${student}/${otherSource}`],
  ), { code: '42501' });
  assert.equal((await database.query(
    'update study_sources set is_selected = true where id = $1', [source],
  )).affectedRows, 0);

  await signIn(student);
  assert.deepEqual((await database.query('select is_selected from study_sources')).rows, [
    { is_selected: false },
  ]);
  assert.deepEqual((await database.query('select body from study_source_sections')).rows, [
    { body: 'Lecture objectives' },
  ]);
  await database.exec('set role anon');
  await assert.rejects(database.query('select id from study_sets'), { code: '42501' });
});
