import { loadEnvConfig } from '@next/env';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Pool } from 'pg';

loadEnvConfig(process.cwd());

async function main() {
  const connectionString = process.env.LOCAL_DATABASE_URL;
  if (!connectionString) throw new Error('LOCAL_DATABASE_URL não está configurada.');
  const url = new URL(connectionString);
  if (!['127.0.0.1', 'localhost', '[::1]', '::1'].includes(url.hostname) || url.port !== '5433' || url.pathname !== '/pizzaria_payments') {
    throw new Error('A migration só pode conectar ao PostgreSQL local isolado pizzaria_payments.');
  }
  const sql = await readFile(resolve(process.cwd(), 'src/lib/infinitepay/migrations/001_infinitepay.sql'), 'utf8');
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 3000 });
  try { await pool.query(sql); }
  finally { await pool.end(); }
  process.stdout.write('Schema local InfinitePay aplicado.\n');
}

main().catch(() => {
  process.stderr.write('Falha ao aplicar o schema PostgreSQL local. Confira LOCAL_DATABASE_URL e o serviço local.\n');
  process.exitCode = 1;
});
