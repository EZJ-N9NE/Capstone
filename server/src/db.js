import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

// Return NUMERIC columns as JS numbers instead of strings.
pg.types.setTypeParser(1700, (value) => (value === null ? null : parseFloat(value)));

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://happnhub:happnhub@localhost:5432/happnhub',
});

export function query(text, params) {
  return pool.query(text, params);
}

// Applies db/init/001_schema.sql. Every statement in it is idempotent, so this is safe to run
// on every start and keeps deployed databases in step with the schema without a manual step.
const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../db/init/001_schema.sql');

export async function ensureSchema() {
  await pool.query(await readFile(schemaPath, 'utf8'));
}
