import { loadEnvFile } from 'node:process';
import { setTimeout } from 'node:timers/promises';
import { Pool } from 'pg';
import { processNextQuiz } from '../lib/server/quiz-worker';
import { databaseOptions } from '../lib/server/database-options';

try {
  loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
}

async function run() {
  const connectionString = process.env.QUIZ_WORKER_DATABASE_URL
    || process.env.SUPABASE_DIRECT_CONNECT_STRING;
  const apiKey = process.env.GEMINI_API_KEY;
  const supabaseUrl = process.env.SUPABASE_PROJECT_URL;
  const model = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  if (!connectionString || !apiKey || !supabaseUrl) {
    console.error('Set the database URL, Gemini API key, and Supabase project URL.');
    process.exitCode = 1;
    return;
  }
  const database = new Pool({ ...databaseOptions(connectionString), max: 2 });
  const once = process.argv.includes('--once');
  let isStopping = false;
  let didReportFailure = false;
  process.on('SIGINT', () => { isStopping = true; });
  process.on('SIGTERM', () => { isStopping = true; });
  database.on('error', () => { console.error('A worker database connection was interrupted.'); });
  try {
    do {
      try {
        const processed = await processNextQuiz({ database, apiKey, supabaseUrl, model });
        if (once) console.info(processed ? 'Processed one quiz job.' : 'No queued jobs.');
        if (didReportFailure) console.info('Quiz worker reconnected.');
        didReportFailure = false;
        if (!processed && !once && !isStopping) await setTimeout(3500);
      } catch {
        if (!didReportFailure) console.error('Quiz worker could not reach or query its database.');
        didReportFailure = true;
        if (once) process.exitCode = 1;
        else if (!isStopping) await setTimeout(10000);
      }
    } while (!once && !isStopping);
  } finally {
    await database.end();
  }
}

run().catch(() => {
  console.error('Quiz worker could not start. Check the server configuration.');
  process.exitCode = 1;
});
