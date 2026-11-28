/** PostgreSQL connection pool and schema setup. */

import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool } = pg;

// Return NUMERIC columns (prices) as numbers instead of strings.
pg.types.setTypeParser(1700, (value) => (value === null ? null : parseFloat(value)));

export const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://happnhub:happnhub@localhost:5432/happnhub',
});

/** Runs a parameterized SQL query. */
export function query(text, params) {
  return pool.query(text, params);
}

const schemaPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../db/init/001_schema.sql');

/** Applies db/init/001_schema.sql. Every statement is safe to re-run, so this runs on every start. */
export async function ensureSchema() {
  await pool.query(await readFile(schemaPath, 'utf8'));
}
