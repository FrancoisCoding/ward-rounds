import { Pool } from 'pg';
import { databaseOptions } from './database-options';

let database: Pool | null = null;

export function getDatabase() {
  const url = process.env.QUIZ_WORKER_DATABASE_URL
    || process.env.SUPABASE_DIRECT_CONNECT_STRING;
  if (!url) return null;
  if (!database) {
    database = new Pool({ ...databaseOptions(url), max: 4, idleTimeoutMillis: 15_000 });
    database.on('error', () => console.error('A quiz database connection was interrupted.'));
  }
  return database;
}
