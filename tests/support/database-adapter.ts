import type { PGlite } from '@electric-sql/pglite';
import type { IDatabaseQuery } from '../../lib/server/database-query';

/** Map embedded PostgreSQL results to the application query contract. */
export function testDatabase(database: PGlite): IDatabaseQuery {
  return {
    async query<Row>(sql: Parameters<IDatabaseQuery['query']>[0],
      values?: Parameters<IDatabaseQuery['query']>[1]) {
      const { rows, affectedRows } = await database.query<Row>(sql, values);
      return { rows, rowCount: affectedRows ?? null };
    },
  };
}
