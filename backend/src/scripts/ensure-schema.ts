import { Client } from 'pg';
import { env } from '../config/env';

async function ensureSchema() {
  const schema = env.DB_SCHEMA;

  if (!/^[a-z_][a-z0-9_]*$/i.test(schema)) {
    throw new Error(`Nome de schema inválido: "${schema}"`);
  }

  const client = new Client({ connectionString: env.DATABASE_URL });
  await client.connect();

  try {
    await client.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    console.log(`[db] Schema "${schema}" verificado/criado com sucesso.`);
  } finally {
    await client.end();
  }
}

ensureSchema().catch((err) => {
  console.error('[db] Erro ao garantir schema:', err);
  process.exit(1);
});