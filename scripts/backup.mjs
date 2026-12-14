// Writes a consistent copy of the database to backups/. Safe to run while the app is running.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const source = process.env.DB_PATH || path.join('data', 'bloodbank.db');
if (!fs.existsSync(source)) {
  console.error(`No database at ${source}`);
  process.exit(1);
}
fs.mkdirSync('backups', { recursive: true });
const target = path.join('backups', `bloodbank-${new Date().toISOString().replace(/[:.]/g, '-')}.db`);
const db = new DatabaseSync(source);
db.prepare('VACUUM INTO ?').run(target);
db.close();
console.log(`Saved ${target}`);
