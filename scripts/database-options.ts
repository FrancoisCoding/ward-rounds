export function databaseOptions(connectionString: string) {
  const database = new URL(connectionString);
  if (database.protocol !== 'postgres:' && database.protocol !== 'postgresql:') {
    throw new Error('Use a PostgreSQL connection URL.');
  }
  for (const option of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat']) {
    database.searchParams.delete(option);
  }
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(database.hostname);
  const certificate = process.env.SUPABASE_DATABASE_CA?.replace(/\\n/g, '\n');
  return {
    connectionString: database.toString(),
    connectionTimeoutMillis: 6000,
    ssl: isLocal ? false : { rejectUnauthorized: true, ca: certificate || undefined },
  };
}
