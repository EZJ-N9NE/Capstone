/** API server entry point. Applies the database schema, then starts listening. */

import 'dotenv/config';
import { createApp } from './app.js';
import { ensureSchema } from './db.js';

const port = Number(process.env.PORT) || 4000;

try {
  await ensureSchema();
} catch (err) {
  console.error('Could not apply database schema:', err.message);
  process.exit(1);
}

createApp().listen(port, () => {
  console.log(`HappnHub API listening on http://localhost:${port}`);
});
