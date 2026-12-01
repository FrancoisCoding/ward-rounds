import { readdir, readFile } from 'node:fs/promises';
import { loadEnvFile } from 'node:process';
import { Client } from 'pg';
import { databaseOptions } from '../lib/server/database-options';

async function run() {
  try {
    loadEnvFile();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const connectionString = process.env.QUIZ_WORKER_DATABASE_URL
    || process.env.SUPABASE_DIRECT_CONNECT_STRING;
  if (!connectionString) throw new Error('Set SUPABASE_DIRECT_CONNECT_STRING.');
  const database = new Client(databaseOptions(connectionString));
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  try {
    await database.connect();
    await database.query('select pg_advisory_lock(29463249)');
    await database.query(`
      create schema if not exists ward_rounds_private;
      create table if not exists ward_rounds_private.schema_migrations (
        filename text primary key,
        applied_at timestamptz not null default now()
      )
    `);
    for (const name of (await readdir(migrations)).filter(name => name.endsWith('.sql')).sort()) {
      const { rows } = await database.query(
        'select 1 from ward_rounds_private.schema_migrations where filename = $1', [name],
      );
      if (rows.length > 0) continue;
      const sql = await readFile(new URL(name, migrations), 'utf8');
      const body = sql.replace(/^begin;\s*/i, '').replace(/\s*commit;\s*$/i, '');
      await database.query('begin');
      try {
        await database.query(body);
        await database.query(
          'insert into ward_rounds_private.schema_migrations (filename) values ($1)', [name],
        );
        await database.query('commit');
        console.info(`Applied ${name}.`);
      } catch (error) {
        await database.query('rollback');
        console.error(`Could not apply ${name}.`);
        throw error;
      }
    }
    console.info('Database migrations are current.');
  } finally {
    await database.end();
  }
}

run().catch(error => {
  const value = error instanceof Error && 'code' in error ? error.code : null;
  const code = typeof value === 'string' && /^[A-Z0-9_]{2,64}$/.test(value) ? value : 'unknown';
  console.error(`Database migration failed (${code}).`);
  process.exitCode = 1;
});
