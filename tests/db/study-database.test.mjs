import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStudyDatabase } from '../support/study-database-fixture.mjs';
import { randomUUID } from 'node:crypto';

const student = '10000000-0000-4000-8000-000000000001';
const classmate = '10000000-0000-4000-8000-000000000002';
const set = '20000000-0000-4000-8000-000000000001';
const source = '20000000-0000-4000-8000-000000000002';
const otherSource = '20000000-0000-4000-8000-000000000003';

test('database keeps saved materials, source selection, and objects private', async (context) => {
  const database = await createStudyDatabase();
  context.after(() => database.close());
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
  await database.query('update study_sources set title = $2 where id = $1',
    [source, 'Renamed lecture notes']);
  await assert.rejects(database.query(
    'update study_sources set title = $2 where id = $1', [source, '   '],
  ), { code: '23514' });
  await assert.rejects(database.query(
    'update study_sources set kind = $2 where id = $1', [source, 'image'],
  ), { code: '42501' });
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
    'update study_sources set is_selected = true, title = $2 where id = $1',
    [source, 'Classmate title'],
  )).affectedRows, 0);

  await signIn(student);
  assert.deepEqual((await database.query('select id,title,is_selected from study_sources')).rows, [
    { id: source, title: 'Renamed lecture notes', is_selected: false },
  ]);
  assert.deepEqual((await database.query('select body from study_source_sections')).rows, [
    { body: 'Lecture objectives' },
  ]);
  await database.exec('set role anon');
  await assert.rejects(database.query('select id from study_sets'), { code: '42501' });
});

test('limits chunked uploads to 50 MB and keeps their receipts private', async context => {
  const database = await createStudyDatabase(false, false, true);
  context.after(() => database.close());
  const bucket = await database.query("select file_size_limit,public from storage.buckets "
    + "where id = 'study-materials'");
  assert.deepEqual(bucket.rows, [{ file_size_limit: 50000000, public: false }]);
  await database.query('insert into auth.users values ($1), ($2)', [student, classmate]);
  await database.exec('set role authenticated');
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [student]);
  await database.query('insert into study_sets (id, title) values ($1, $2)', [set, 'Exam one']);
  const prepare = (size) => database.query(
    'insert into study_source_uploads (id,study_set_id,filename,title,byte_count) '
    + 'values ($1,$2,$3,$4,$5)',
    [randomUUID(), set, 'Lecture.pptx', 'Lecture', size],
  );
  await prepare(50_000_000);
  await assert.rejects(prepare(50_000_001), { code: '23514' });
  assert.equal((await database.query('select id from study_source_uploads')).rows.length, 1);

  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [classmate]);
  assert.deepEqual((await database.query('select id from study_source_uploads')).rows, []);
  await assert.rejects(prepare(12_000_000), { code: '23503' });
});
