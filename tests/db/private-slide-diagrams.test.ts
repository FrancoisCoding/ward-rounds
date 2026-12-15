import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { readSourceDiagram } from '../../lib/server/private-slide-diagrams';
import { createStudyDatabase } from '../support/study-database-fixture.mjs';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8hoAAAAASUVORK5CYII=',
  'base64',
);

function deck() {
  return zipSync({
    'ppt/presentation.xml': strToU8('<p:presentation xmlns:p="p" xmlns:r="r"><p:sldIdLst>'
      + '<p:sldId r:id="two"/><p:sldId r:id="one"/><p:sldId r:id="three"/>'
      + '</p:sldIdLst></p:presentation>'),
    'ppt/_rels/presentation.xml.rels': strToU8('<Relationships>'
      + '<Relationship Id="one" Target="slides/slide1.xml"/>'
      + '<Relationship Id="two" Target="slides/slide2.xml"/>'
      + '<Relationship Id="three" Target="slides/slide3.xml"/></Relationships>'),
    'ppt/slides/slide1.xml': strToU8('<a:blip r:embed="first"/>'),
    'ppt/slides/slide2.xml': strToU8('<a:blip r:embed="second"/><a:blip r:embed="first"/>'),
    'ppt/slides/slide3.xml': strToU8('<a:t>No diagram</a:t>'),
    'ppt/slides/_rels/slide1.xml.rels': strToU8('<Relationships>'
      + '<Relationship Id="first" Target="../media/first.png"/></Relationships>'),
    'ppt/slides/_rels/slide2.xml.rels': strToU8('<Relationships>'
      + '<Relationship Id="first" Target="../media/first.png"/>'
      + '<Relationship Id="second" Target="../media/second.png"/></Relationships>'),
    'ppt/media/first.png': png,
    'ppt/media/second.png': Buffer.concat([png, Buffer.from([1])]),
  });
}

test('indexes an owned deck once and reads ordered images across slides and requests',
  async context => {
    const database = await createStudyDatabase();
    context.after(() => database.close());
    const ownerId = randomUUID();
    const sourceId = randomUUID();
    const replacementId = randomUUID();
    const setId = randomUUID();
    await database.query('INSERT INTO auth.users (id) VALUES ($1)', [ownerId]);
    await database.query('INSERT INTO public.study_sets (id, owner_id, title) VALUES ($1, $2, $3)',
      [setId, ownerId, 'Diagram study']);
    for (const id of [sourceId, replacementId]) {
      await database.query(`
        INSERT INTO public.study_sources (id, study_set_id, owner_id, title, kind, object_path)
        VALUES ($1, $2, $3, 'Private slides', 'pptx', $4)
      `, [id, setId, ownerId, ownerId + '/' + id]);
    }
    const query = database.query.bind(database);
    const pool = {
      query,
      connect: async () => ({ query, release() {} }),
    };
    const source = { sourceId, ownerId };
    let downloads = 0;
    async function loadArchive() {
      downloads += 1;
      return deck();
    }

    const first = await readSourceDiagram(pool, source, 1, 0, loadArchive);
    assert.equal(first.status, 'found');
    assert.equal(first.count, 2);
    assert.deepEqual(Buffer.from(first.bytes), Buffer.concat([png, Buffer.from([1])]));

    const second = await readSourceDiagram(pool, source, 1, 1, loadArchive);
    assert.equal(second.status, 'found');
    assert.equal(second.count, 2);
    assert.deepEqual(Buffer.from(second.bytes), png);
    const shared = await readSourceDiagram(pool, source, 2, 0, loadArchive);
    assert.equal(shared.status, 'found');
    assert.equal(shared.count, 1);
    assert.deepEqual(Buffer.from(shared.bytes), png);
    assert.deepEqual(await readSourceDiagram(pool, source, 3, 0, loadArchive),
      { status: 'missing' });
    assert.equal(downloads, 1);
    const { rows: [stored] } = await database.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM public.study_source_diagram_media',
    );
    assert.equal(stored.count, 2);

    assert.equal((await readSourceDiagram(pool, { sourceId: replacementId, ownerId },
      1, 0, loadArchive)).status, 'found');
    assert.equal(downloads, 2);
    assert.equal((await readSourceDiagram(pool, source, 1, 1, loadArchive)).status, 'found');
    assert.equal(downloads, 2);

    await database.exec('SET ROLE authenticated');
    await assert.rejects(database.query('SELECT bytes FROM public.study_source_diagram_media'),
      { code: '42501' });
    await database.exec('RESET ROLE');
    await database.query('DELETE FROM public.study_sources WHERE id = $1', [sourceId]);
    const { rows } = await database.query(
      'SELECT source_id FROM public.study_source_diagram_indexes WHERE source_id = $1', [sourceId],
    );
    assert.deepEqual(rows, []);
  });
