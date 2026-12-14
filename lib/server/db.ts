import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { BLOOD_TYPES, LOCALITIES } from '../domain.ts';
import { loadConfig, type Config } from './config.ts';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS banks (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, license TEXT NOT NULL UNIQUE, phone TEXT NOT NULL,
  email TEXT NOT NULL, address TEXT NOT NULL, locality TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','suspended')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock (
  bank_id INTEGER NOT NULL REFERENCES banks(id) ON DELETE CASCADE, blood_type TEXT NOT NULL,
  units INTEGER NOT NULL DEFAULT 0 CHECK (units >= 0), updated_at TEXT NOT NULL,
  PRIMARY KEY (bank_id, blood_type)
);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('donor','staff','admin')),
  username TEXT UNIQUE, email TEXT UNIQUE, phone TEXT UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL,
  bank_id INTEGER REFERENCES banks(id), blood_type TEXT, age INTEGER, address TEXT, locality TEXT,
  available INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1,
  points INTEGER NOT NULL DEFAULT 0 CHECK (points >= 0), last_donation_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY, donor_id INTEGER NOT NULL REFERENCES users(id),
  bank_id INTEGER NOT NULL REFERENCES banks(id), blood_type TEXT NOT NULL,
  recorded_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS requests (
  id INTEGER PRIMARY KEY, requester_id INTEGER NOT NULL REFERENCES users(id), blood_type TEXT NOT NULL,
  urgency TEXT NOT NULL, hospital TEXT NOT NULL, locality TEXT NOT NULL, radius_km REAL NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','fulfilled','cancelled')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY, request_id INTEGER REFERENCES requests(id) ON DELETE CASCADE,
  donor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, message TEXT NOT NULL,
  response TEXT CHECK (response IN ('accepted','declined')), created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS redemptions (
  id INTEGER PRIMARY KEY, donor_id INTEGER NOT NULL REFERENCES users(id), reward TEXT NOT NULL,
  partner TEXT NOT NULL, code TEXT NOT NULL UNIQUE, cost INTEGER NOT NULL, created_at TEXT NOT NULL
);
`;

export type Row = Record<string, any>;
export const now = () => new Date().toISOString();

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  return `${salt.toString('hex')}:${crypto.scryptSync(password, salt, 32).toString('hex')}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(':');
  const actual = crypto.scryptSync(password, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(actual, Buffer.from(hash, 'hex'));
}

export const all = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).all(...args) as Row[];
export const get = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).get(...args) as Row | undefined;
export const run = (db: DatabaseSync, sql: string, ...args: SQLInputValue[]) => db.prepare(sql).run(...args);

export function insert(db: DatabaseSync, table: string, row: Record<string, SQLInputValue>) {
  const keys = Object.keys(row);
  const sql = `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`;
  return Number(db.prepare(sql).run(...Object.values(row)).lastInsertRowid);
}

// node:sqlite is synchronous, so fn must be too.
export function transaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function createBank(db: DatabaseSync, bank: Record<string, string>, units: number[] = []) {
  const id = insert(db, 'banks', { ...bank, created_at: now() });
  BLOOD_TYPES.forEach((type, i) => insert(db, 'stock', { bank_id: id, blood_type: type, units: units[i] ?? 0, updated_at: now() }));
  return id;
}

export function createUser(db: DatabaseSync, { password, ...user }: Record<string, SQLInputValue> & { password: string }) {
  return insert(db, 'users', { ...user, password_hash: hashPassword(password), created_at: now() });
}

function seedDemo(db: DatabaseSync) {
  // Units are listed in BLOOD_TYPES order: O-, O+, A-, A+, B-, B+, AB-, AB+
  const banks = (
    [
      ['Lions Blood Bank & Research Foundation', 'TN-BB-001', '+914428414949', 'contact@lionbloodbank.example', '130 Marshall Road, Egmore', 'Egmore', [20, 40, 15, 25, 10, 30, 5, 8]],
      ['Jeevan Blood Bank & Research Center', 'TN-BB-002', '+914242434561', 'info@jeevanbloodbank.example', 'Nungambakkam High Road', 'Nungambakkam', [18, 35, 12, 20, 8, 25, 3, 6]],
      ['Kanchi Kamakoti Blood Bank', 'TN-BB-003', '+914422222222', 'help@kanchi.example', 'Sterling Road, Nungambakkam', 'Nungambakkam', [15, 32, 10, 18, 6, 22, 2, 4]],
    ] as const
  ).map(([name, license, phone, email, address, locality, units]) =>
    createBank(db, { name, license, phone, email, address, locality, status: 'approved' }, [...units]));

  createUser(db, { role: 'staff', username: 'staff001', password: 'admin123', name: 'Dr. Sarah Johnson', email: 'staff001@demo.example', bank_id: banks[0] });

  // These phone numbers are deliberately unreachable so a demo can never text a real person.
  const donors = [
    ['Joni Raiden', 'donor@test.com', '+910000000001', 'O+', 28, 'Chromepet', 700],
    ['Priya Raman', 'priya@demo.example', '+910000000002', 'O-', 31, 'Egmore', 500],
    ['Arun Kumar', 'arun@demo.example', '+910000000003', 'A+', 24, 'Nungambakkam', 0],
    ['Meena Iyer', 'meena@demo.example', '+910000000004', 'B+', 40, 'T Nagar', 1000],
    ['Farhan Ali', 'farhan@demo.example', '+910000000005', 'AB+', 35, 'Adyar', 0],
  ] as const;
  for (const [name, email, phone, blood_type, age, locality, points] of donors) {
    createUser(db, { role: 'donor', name, email, phone, password: 'password123', blood_type, age, locality, address: locality, points });
  }
}

// Adds columns introduced after a database was first created.
function migrate(db: DatabaseSync) {
  const columns = {
    users: ['lat REAL', 'lng REAL', 'location_at TEXT'],
    requests: ['lat REAL', 'lng REAL', 'next_widen_at TEXT'],
  };
  for (const [table, list] of Object.entries(columns)) {
    const existing = all(db, `PRAGMA table_info(${table})`).map((c) => c.name);
    for (const column of list) {
      if (!existing.includes(column.split(' ')[0])) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column}`);
    }
  }
}

// Demo donors sit at the centre of their area so the feature can be tried without real locations.
function placeDemoDonors(db: DatabaseSync) {
  const demo = all(db, "SELECT id, locality FROM users WHERE role = 'donor' AND lat IS NULL AND (email = 'donor@test.com' OR email LIKE '%@demo.example')");
  for (const d of demo) run(db, 'UPDATE users SET lat = ?, lng = ? WHERE id = ?', ...LOCALITIES[d.locality], d.id);
}

export function openDatabase(config: Pick<Config, 'dbPath' | 'seedDemo' | 'adminPassword'>) {
  if (config.dbPath !== ':memory:') fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });
  const db = new DatabaseSync(config.dbPath);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000');
  db.exec(SCHEMA);
  migrate(db);

  if (!get(db, "SELECT 1 FROM users WHERE role = 'admin'")) {
    const password = config.adminPassword || (config.seedDemo ? 'admin123' : '');
    if (!password) throw new Error('Set ADMIN_PASSWORD to create the first administrator account.');
    transaction(db, () => {
      createUser(db, { role: 'admin', username: 'admin', name: 'System Administrator', password });
      if (config.seedDemo) seedDemo(db);
    });
  }
  if (config.seedDemo) placeDemoDonors(db);
  return db;
}

// One connection per server process, kept across hot reloads.
const store = globalThis as unknown as { app?: { db: DatabaseSync; config: Config } };
export function getContext() {
  if (!store.app) {
    const config = loadConfig();
    store.app = { config, db: openDatabase(config) };
  }
  return store.app;
}
