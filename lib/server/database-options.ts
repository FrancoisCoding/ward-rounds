import { supabaseRootCertificate } from './supabase-root-ca';

export function databaseOptions(connectionString: string) {
  const database = new URL(connectionString);
  if ((!['postgres:', 'postgresql:'].includes(database.protocol)) || !database.hostname) {
    throw new Error('Use a PostgreSQL connection URL.');
  }
  for (const option of [
    'host', 'hostaddr', 'port', 'ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert',
    'uselibpqcompat',
  ]) {
    database.searchParams.delete(option);
  }
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname);
  const isSupabase = database.hostname.endsWith('.pooler.supabase.com')
    || /^db\.[a-z0-9]+\.supabase\.co$/.test(database.hostname);
  const certificate = process.env.SUPABASE_DATABASE_CA?.replace(/\\n/g, '\n');
  return {
    connectionString: database.toString(),
    connectionTimeoutMillis: 6000,
    ssl: isLocal ? false : {
      rejectUnauthorized: true,
      ca: certificate || (isSupabase ? supabaseRootCertificate : undefined),
    },
  };
}
