import { extractSlideDiagram, indexSlideDiagrams } from './slide-diagram';

type TQueryValue = string | number | Uint8Array | null;

interface IDiagramQueries {
  query<Row>(sql: string, values?: TQueryValue[]): Promise<{ rows: Row[] }>;
}

interface IDiagramTransaction extends IDiagramQueries {
  release(): void;
}

interface IDiagramDatabase extends IDiagramQueries {
  connect(): Promise<IDiagramTransaction>;
}

interface ISourceKey {
  sourceId: string;
  ownerId: string;
}

interface ICachedSlide {
  is_indexed: boolean;
  bytes: Uint8Array | null;
  mime: string | null;
  image_count: number | null;
}

type TDeckIndex = NonNullable<ReturnType<typeof indexSlideDiagrams>>;
type TDiagramResult =
  | { status: 'found'; bytes: Uint8Array; mime: string; count: number }
  | { status: 'missing' | 'busy' };

async function readCachedSlide(database: IDiagramQueries, source: ISourceKey,
  position: number, index: number) {
  const { rows: [row] } = await database.query<ICachedSlide>(`
    SELECT sections.slide_media IS NOT NULL AS is_indexed, media.bytes, media.mime,
      jsonb_array_length(slide.images) AS image_count
    FROM public.study_source_diagram_indexes AS sections
    CROSS JOIN LATERAL (SELECT sections.slide_media -> ($3::int - 1) AS images) AS slide
    LEFT JOIN public.study_source_diagram_media AS media
      ON media.source_id = sections.source_id AND media.owner_id = sections.owner_id
      AND media.media_index = (slide.images ->> $4::int)::int
    WHERE sections.source_id = $1 AND sections.owner_id = $2
  `, [source.sourceId, source.ownerId, position, index]);
  return row;
}

async function saveIndex(database: IDiagramQueries, source: ISourceKey, deck: TDeckIndex | null) {
  await database.query(`
    INSERT INTO public.study_source_diagram_indexes (source_id, owner_id, slide_media)
    VALUES ($1, $2, $3::jsonb)
  `, [source.sourceId, source.ownerId, deck ? JSON.stringify(deck.slides) : null]);

  if (!deck) return;
  let batch: TQueryValue[] = [source.sourceId, source.ownerId];
  let tuples: string[] = [];
  let batchSize = 0;

  async function insertBatch() {
    if (!tuples.length) return;
    await database.query(`
      INSERT INTO public.study_source_diagram_media (source_id, owner_id, media_index, mime, bytes)
      VALUES ${tuples.join(', ')}
    `, batch);
    batch = [source.sourceId, source.ownerId];
    tuples = [];
    batchSize = 0;
  }

  for (const [index, image] of deck.media.entries()) {
    if (batchSize + image.bytes.length > 4 * 1024 * 1024 || tuples.length === 32) {
      await insertBatch();
    }
    const first = batch.length + 1;
    tuples.push(`($1, $2, $${first}, $${first + 1}, $${first + 2})`);
    batch.push(index, image.mime, Buffer.from(image.bytes.buffer, image.bytes.byteOffset,
      image.bytes.byteLength));
    batchSize += image.bytes.length;
  }
  await insertBatch();
}

function cachedResult(row: ICachedSlide): TDiagramResult {
  return row.bytes && row.mime && row.image_count
    ? { status: 'found', bytes: row.bytes, mime: row.mime, count: row.image_count }
    : { status: 'missing' };
}

async function readUncachedSlide(loadArchive: () => Promise<Uint8Array>, position: number,
  index: number): Promise<TDiagramResult> {
  const image = extractSlideDiagram(await loadArchive(), position, index);
  return image ? { status: 'found', ...image } : { status: 'missing' };
}

/** Serve one image from the private index or build the index for this source once. */
export async function readSourceDiagram(database: IDiagramDatabase | null, source: ISourceKey,
  position: number, index: number, loadArchive: () => Promise<Uint8Array>): Promise<TDiagramResult> {
  if (!database) return readUncachedSlide(loadArchive, position, index);
  const existing = await readCachedSlide(database, source, position, index);
  if (existing) return existing.is_indexed
    ? cachedResult(existing) : readUncachedSlide(loadArchive, position, index);

  const transaction = await database.connect();
  try {
    await transaction.query('BEGIN');
    const { rows: [lock] } = await transaction.query<{ acquired: boolean }>(`
      SELECT pg_try_advisory_xact_lock(hashtextextended($1, 72003951)) AS acquired
    `, [source.sourceId]);
    if (!lock.acquired) {
      await transaction.query('ROLLBACK');
      return { status: 'busy' };
    }
    const concurrent = await readCachedSlide(transaction, source, position, index);
    if (concurrent) {
      await transaction.query('COMMIT');
      return concurrent.is_indexed ? cachedResult(concurrent)
        : readUncachedSlide(loadArchive, position, index);
    }
    const archive = await loadArchive();
    const deck = indexSlideDiagrams(archive);
    const slide = deck?.slides[position - 1];
    const mediaIndex = slide?.[index];
    const media = deck && mediaIndex !== undefined ? deck.media[mediaIndex] : null;
    const image = deck
      ? (slide && media ? { ...media, count: slide.length } : null)
      : extractSlideDiagram(archive, position, index);

    await saveIndex(transaction, source, deck);
    await transaction.query('COMMIT');
    return image ? { status: 'found', ...image } : { status: 'missing' };
  } catch (error) {
    await transaction.query('ROLLBACK');
    throw error;
  } finally {
    transaction.release();
  }
}
