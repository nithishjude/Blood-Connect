import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  BLOOD_TYPES, LOCALITY_NAMES, POINTS_PER_DONATION, REWARDS, URGENCIES,
  ALERT_RADIUS_M, distanceMeters, donorTypesFor, nearestArea, nextEligibleDate, type BloodType, type Role,
} from '../domain.ts';
import type { Config } from './config.ts';
import { all, createBank, createUser, get, insert, now, run, transaction, verifyPassword, type Row } from './db.ts';
import { notify } from './notify.ts';

export type Context = { db: DatabaseSync; config: Config };

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
const fail = (status: number, message: string): never => {
  throw new HttpError(status, message);
};

// ---- validation ----
const text = (label: string, max = 120) =>
  z.string({ error: `${label} is required.` }).trim().min(1, `${label} is required.`).max(max, `${label} is too long.`);
const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address.'));
const phone = text('Phone number', 20)
  .transform((s) => s.replace(/[\s()-]/g, ''))
  .transform((s) => (/^\d{10}$/.test(s) ? `+91${s}` : s))
  .pipe(z.string().regex(/^\+\d{8,15}$/, 'Enter a 10 digit phone number, or include the country code.'));
const password = z.string().min(8, 'Password must be at least 8 characters.').max(200, 'Password is too long.');
const bloodType = z.enum(BLOOD_TYPES, { error: 'Choose a blood type.' });
const locality = z.enum(LOCALITY_NAMES as [string, ...string[]], { error: 'Choose an area.' });
const age = z.coerce.number().int().min(18, 'Donors must be 18 to 65 years old.').max(65, 'Donors must be 18 to 65 years old.');

const lat = z.number({ error: 'Share your location first.' }).min(-90).max(90);
const lng = z.number({ error: 'Share your location first.' }).min(-180).max(180);

const schemas = {
  location: z.object({ lat, lng }),
  login: z.object({ identifier: text('Email, phone or ID'), password: z.string().min(1, 'Password is required.').max(200) }),
  donor: z.object({ name: text('Name'), email, phone, password, bloodType, age, locality, address: text('Address', 250) }),
  bank: z.object({
    bankName: text('Blood bank name'), license: text('License number', 60), name: text('Contact person'),
    email, phone, password, locality, address: text('Address', 250),
  }),
  profile: z.object({ name: text('Name'), phone, age, locality, address: text('Address', 250), available: z.boolean() }),
  request: z.object({
    bloodType, urgency: z.enum(URGENCIES, { error: 'Choose an urgency level.' }), hospital: text('Hospital', 160),
    lat, lng, note: z.string().trim().max(300).default(''),
  }),
  status: z.object({ status: z.enum(['fulfilled', 'cancelled']) }),
  response: z.object({ response: z.enum(['accepted', 'declined']) }),
  redeem: z.object({ reward: z.string(), partner: z.string() }),
  stock: z.object({ bloodType, change: z.number().int().min(-1000).max(1000).refine((n) => n !== 0, 'Enter a number of units.') }),
  broadcast: z.object({ bloodType: z.union([bloodType, z.literal('')]), message: text('Message', 300) }),
  bankStatus: z.object({ status: z.enum(['approved', 'suspended']) }),
  active: z.object({ active: z.boolean() }),
};

function parse<S extends z.ZodType>(schema: S, body: unknown): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) fail(400, result.error.issues[0].message);
  return result.data as z.output<S>;
}

// ---- rate limiting ----
const hits = new Map<string, number[]>();
function limit(key: string, max: number, minutes: number) {
  const time = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => time - t < minutes * 60000);
  if (recent.length >= max) fail(429, 'Too many attempts. Please wait a few minutes and try again.');
  recent.push(time);
  hits.set(key, recent);
}

// ---- serialisers ----
const USER_SQL = `SELECT u.*, b.name AS bank_name, b.status AS bank_status FROM users u LEFT JOIN banks b ON b.id = u.bank_id`;
const toUser = (u: Row) => ({
  id: u.id, role: u.role as Role, name: u.name, username: u.username, email: u.email, phone: u.phone,
  bankId: u.bank_id, bankName: u.bank_name, bankStatus: u.bank_status, bloodType: u.blood_type, age: u.age,
  address: u.address, locality: u.locality, available: !!u.available, active: !!u.active, points: u.points,
  hasLocation: u.lat !== null, lastDonationAt: u.last_donation_at, nextEligibleAt: nextEligibleDate(u.last_donation_at), createdAt: u.created_at,
});

function banks(db: DatabaseSync, onlyApproved: boolean) {
  const stock = all(db, 'SELECT * FROM stock');
  return all(db, `SELECT * FROM banks ${onlyApproved ? "WHERE status = 'approved'" : ''} ORDER BY name`).map((b) => ({
    id: b.id, name: b.name, license: b.license, phone: b.phone, email: b.email, address: b.address,
    locality: b.locality, status: b.status,
    stock: Object.fromEntries(stock.filter((s) => s.bank_id === b.id).map((s) => [s.blood_type, s.units])),
  }));
}

// Donor phone numbers are included only for donors who accepted, and only for the requester and staff.
function requests(db: DatabaseSync, where: string, args: number[], showRequesterPhone: boolean) {
  return all(
    db,
    `SELECT r.*, u.name AS requester, u.phone AS requester_phone,
       (SELECT COUNT(*) FROM alerts a WHERE a.request_id = r.id) AS notified
     FROM requests r JOIN users u ON u.id = r.requester_id ${where}
     ORDER BY r.status = 'open' DESC, r.id DESC LIMIT 100`,
    ...args,
  ).map((r) => {
    const responders = all(
      db,
      `SELECT u.name, u.phone, u.blood_type AS bloodType FROM alerts a JOIN users u ON u.id = a.donor_id
       WHERE a.request_id = ? AND a.response = 'accepted'`,
      r.id,
    ).map((x) => ({ ...x }));
    return {
      id: r.id, bloodType: r.blood_type, urgency: r.urgency, hospital: r.hospital, locality: r.locality,
      radiusKm: r.radius_km, note: r.note, status: r.status, createdAt: r.created_at, requester: r.requester,
      requesterPhone: showRequesterPhone ? r.requester_phone : null, notified: r.notified,
      accepted: responders.length, responders,
    };
  });
}

const donationsSql = `SELECT d.id, d.blood_type AS bloodType, d.created_at AS createdAt, b.name AS bankName, u.name AS donorName
  FROM donations d JOIN banks b ON b.id = d.bank_id JOIN users u ON u.id = d.donor_id`;

// ---- routes ----
type Args = Context & { user: Row; body: unknown; params: number[]; ip: string; startSession: (id: number) => void; endSession: () => void };
type Route = [method: string, path: string, access: 'public' | 'any' | Role, handler: (a: Args) => unknown];

const routes: Route[] = [
  ['GET', 'me', 'public', ({ user }) => ({ user: user ? toUser(user) : null })],
  ['GET', 'meta', 'public', ({ config }) => ({ demo: config.seedDemo, live: config.live })],

  ['POST', 'auth/login', 'public', ({ db, body, ip, startSession }) => {
    const input = parse(schemas.login, body);
    const id = input.identifier.toLowerCase();
    limit(`login:${ip}`, 30, 10);
    limit(`login:${id}`, 8, 10);
    const digits = id.replace(/[\s()-]/g, '');
    const user = get(db, `${USER_SQL} WHERE lower(u.email) = ? OR lower(u.username) = ? OR u.phone = ?`, id, id, /^\d{10}$/.test(digits) ? `+91${digits}` : digits);
    if (!user || !verifyPassword(input.password, user.password_hash)) fail(401, 'Those details do not match an account.');
    if (!user!.active) fail(403, 'This account has been deactivated.');
    startSession(user!.id);
    return { user: toUser(user!) };
  }],
  ['POST', 'auth/logout', 'public', ({ endSession }) => (endSession(), { ok: true })],

  ['POST', 'auth/register-donor', 'public', ({ db, body, ip, user, startSession }) => {
    const { password: pw, bloodType: type, ...donor } = parse(schemas.donor, body);
    limit(`register:${ip}`, 20, 60);
    if (get(db, 'SELECT 1 FROM users WHERE email = ? OR phone = ?', donor.email, donor.phone)) {
      fail(409, 'An account with that email or phone number already exists.');
    }
    const id = createUser(db, { ...donor, role: 'donor', password: pw, blood_type: type });
    // Admins adding a donor stay signed in as themselves.
    if (user?.role !== 'admin') startSession(id);
    return { user: toUser(get(db, `${USER_SQL} WHERE u.id = ?`, id)!) };
  }],

  ['POST', 'auth/register-bank', 'public', ({ db, body, ip }) => {
    const input = parse(schemas.bank, body);
    limit(`register:${ip}`, 20, 60);
    if (get(db, 'SELECT 1 FROM users WHERE email = ? OR phone = ?', input.email, input.phone)) {
      fail(409, 'An account with that email or phone number already exists.');
    }
    if (get(db, 'SELECT 1 FROM banks WHERE license = ?', input.license)) fail(409, 'That license number is already registered.');
    return transaction(db, () => {
      const bankId = createBank(db, {
        name: input.bankName, license: input.license, phone: input.phone, email: input.email,
        address: input.address, locality: input.locality,
      });
      const username = `staff${String(bankId).padStart(3, '0')}`;
      createUser(db, { role: 'staff', username, name: input.name, email: input.email, phone: input.phone, password: input.password, bank_id: bankId });
      return { username };
    });
  }],

  ['GET', 'banks', 'any', ({ db, user }) => ({ banks: banks(db, user.role !== 'admin') })],

  // ---- donor ----
  ['GET', 'donor/summary', 'donor', ({ db, user }) => ({
    user: toUser(user),
    donations: all(db, `${donationsSql} WHERE d.donor_id = ? ORDER BY d.id DESC`, user.id),
    alerts: all(
      db,
      `SELECT a.id, a.message, a.response, a.created_at AS createdAt, r.status AS requestStatus,
         r.blood_type AS bloodType, r.urgency, r.hospital
       FROM alerts a LEFT JOIN requests r ON r.id = a.request_id WHERE a.donor_id = ? ORDER BY a.id DESC LIMIT 30`,
      user.id,
    ),
    redemptions: all(db, 'SELECT id, reward, partner, code, cost, created_at AS createdAt FROM redemptions WHERE donor_id = ? ORDER BY id DESC', user.id),
  })],

  ['PATCH', 'donor/profile', 'donor', ({ db, user, body }) => {
    const p = parse(schemas.profile, body);
    if (get(db, 'SELECT 1 FROM users WHERE phone = ? AND id <> ?', p.phone, user.id)) fail(409, 'Another account uses that phone number.');
    run(db, 'UPDATE users SET name=?, phone=?, age=?, locality=?, address=?, available=? WHERE id=?',
      p.name, p.phone, p.age, p.locality, p.address, p.available ? 1 : 0, user.id);
    return { user: toUser(get(db, `${USER_SQL} WHERE u.id = ?`, user.id)!) };
  }],

  ['POST', 'donor/location', 'donor', ({ db, user, body }) => {
    const p = parse(schemas.location, body);
    run(db, 'UPDATE users SET lat = ?, lng = ? WHERE id = ?', p.lat, p.lng, user.id);
    return { ok: true };
  }],

  ['POST', 'donor/alerts/:id', 'donor', async ({ db, config, user, body, params }) => {
    const { response } = parse(schemas.response, body);
    const previous = get(db, 'SELECT response, request_id FROM alerts WHERE id = ? AND donor_id = ?', params[0], user.id);
    const changed = run(
      db,
      `UPDATE alerts SET response = ? WHERE id = ? AND donor_id = ?
       AND request_id IN (SELECT id FROM requests WHERE status = 'open')`,
      response, params[0], user.id,
    ).changes;
    if (!changed) fail(404, 'This request is no longer open.');
    if (response === 'accepted' && previous!.response !== 'accepted') {
      const seeker = get(db, 'SELECT u.id, u.phone, u.email FROM requests r JOIN users u ON u.id = r.requester_id WHERE r.id = ?', previous!.request_id)!;
      const message = `Donor found: ${user.name} (${user.blood_type}) can help. Call ${user.phone}.`;
      insert(db, 'alerts', { donor_id: seeker.id, message, created_at: now() });
      await notify(config, [seeker as any], 'A blood donor can help', message);
    }
    return { ok: true };
  }],

  ['GET', 'donor/requests', 'donor', ({ db, user }) => ({ requests: requests(db, 'WHERE r.requester_id = ?', [user.id], false) })],

  ['POST', 'donor/requests', 'donor', async ({ db, config, user, body }) => {
    const input = parse(schemas.request, body);
    if (get(db, "SELECT 1 FROM requests WHERE requester_id = ? AND blood_type = ? AND status = 'open'", user.id, input.bloodType)) {
      fail(409, `You already have an open ${input.bloodType} request. Close it before sending another.`);
    }
    limit(`alert:${user.id}`, 3, 60);
    const types = donorTypesFor(input.bloodType);
    const point: [number, number] = [input.lat, input.lng];
    const area = nearestArea(point);
    const nearby = all(
      db,
      `SELECT id, phone, email, lat, lng, last_donation_at FROM users
       WHERE role = 'donor' AND active = 1 AND available = 1 AND lat IS NOT NULL AND id <> ?
       AND blood_type IN (${types.map(() => '?').join(',')})`,
      user.id, ...types,
    )
      .filter((d) => !nextEligibleDate(d.last_donation_at))
      .map((d) => ({ ...d, metres: distanceMeters(point, [d.lat, d.lng]) }))
      .filter((d) => d.metres <= ALERT_RADIUS_M)
      .sort((a, b) => a.metres - b.metres)
      .slice(0, 100) as Row[];

    const message = `${input.urgency} need for ${input.bloodType} blood at ${input.hospital}.` +
      `${input.note ? ` ${input.note}` : ''} Sign in to BloodConnect to respond.`;
    const outcome = nearby.length
      ? `${nearby.length} compatible donor${nearby.length === 1 ? '' : 's'} within ${ALERT_RADIUS_M / 1000} km of ${input.hospital} ${nearby.length === 1 ? 'has' : 'have'} been alerted. You will be told when someone accepts.`
      : `No ${input.bloodType} compatible donor is available within ${ALERT_RADIUS_M / 1000} km of ${input.hospital}. Please call a blood bank.`;
    transaction(db, () => {
      const requestId = insert(db, 'requests', {
        requester_id: user.id, blood_type: input.bloodType, urgency: input.urgency, hospital: input.hospital,
        locality: area, radius_km: ALERT_RADIUS_M / 1000, lat: input.lat, lng: input.lng, note: input.note || null, created_at: now(),
      });
      for (const d of nearby) insert(db, 'alerts', { request_id: requestId, donor_id: d.id, message, created_at: now() });
      insert(db, 'alerts', { donor_id: user.id, message: outcome, created_at: now() });
    });
    const delivery = await notify(config, nearby as any, `${input.bloodType} blood needed`, message);
    await notify(config, [user as any], 'Your blood request', outcome);
    return { notified: nearby.length, message: outcome, delivery };
  }],

  ['POST', 'requests/:id/status', 'any', ({ db, user, body, params }) => {
    const { status } = parse(schemas.status, body);
    const request = get(db, 'SELECT requester_id FROM requests WHERE id = ?', params[0]);
    if (!request) fail(404, 'Request not found.');
    if (user.role === 'donor' && request!.requester_id !== user.id) fail(403, 'You can only close your own requests.');
    if (!run(db, "UPDATE requests SET status = ? WHERE id = ? AND status = 'open'", status, params[0]).changes) {
      fail(409, 'This request is already closed.');
    }
    return { ok: true };
  }],

  ['POST', 'donor/redeem', 'donor', ({ db, user, body }) => {
    const input = parse(schemas.redeem, body);
    const reward = REWARDS.find((r) => r.id === input.reward);
    if (!reward || !reward.partners.includes(input.partner)) fail(400, 'Choose a reward and partner.');
    const code = `${reward!.prefix}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    transaction(db, () => {
      const paid = run(db, 'UPDATE users SET points = points - ? WHERE id = ? AND points >= ?', reward!.cost, user.id, reward!.cost).changes;
      if (!paid) fail(409, 'You do not have enough points for this reward.');
      insert(db, 'redemptions', { donor_id: user.id, reward: reward!.label, partner: input.partner, code, cost: reward!.cost, created_at: now() });
    });
    return { code };
  }],

  // ---- staff ----
  ['GET', 'staff/summary', 'staff', ({ db, user }) => ({
    bank: banks(db, false).find((b) => b.id === user.bank_id),
    openRequests: get(db, "SELECT COUNT(*) AS n FROM requests WHERE status = 'open'")!.n,
    todayDonations: get(db, "SELECT COUNT(*) AS n FROM donations WHERE bank_id = ? AND date(created_at,'localtime') = date('now','localtime')", user.bank_id)!.n,
    recent: all(db, `${donationsSql} WHERE d.bank_id = ? ORDER BY d.id DESC LIMIT 8`, user.bank_id),
  })],

  ['POST', 'staff/stock', 'staff', ({ db, user, body }) => {
    const input = parse(schemas.stock, body);
    const changed = run(db, 'UPDATE stock SET units = units + ?, updated_at = ? WHERE bank_id = ? AND blood_type = ? AND units + ? >= 0',
      input.change, now(), user.bank_id, input.bloodType, input.change).changes;
    if (!changed) fail(409, 'There are not that many units in stock.');
    return { ok: true };
  }],

  ['GET', 'staff/requests', 'staff', ({ db }) => ({ requests: requests(db, '', [], true) })],

  ['GET', 'staff/donors', 'staff', ({ db }) => ({
    donors: all(db, `${USER_SQL} WHERE u.role = 'donor' AND u.active = 1 ORDER BY u.name`).map(toUser),
  })],

  ['POST', 'staff/donations/:id', 'staff', ({ db, user, params }) => {
    transaction(db, () => {
      const donor = get(db, "SELECT * FROM users WHERE id = ? AND role = 'donor' AND active = 1", params[0]);
      if (!donor) fail(404, 'Donor not found.');
      if (nextEligibleDate(donor!.last_donation_at)) fail(409, 'This donor donated less than 90 days ago.');
      const time = now();
      insert(db, 'donations', { donor_id: donor!.id, bank_id: user.bank_id, blood_type: donor!.blood_type, recorded_by: user.id, created_at: time });
      run(db, 'UPDATE users SET points = points + ?, last_donation_at = ? WHERE id = ?', POINTS_PER_DONATION, time, donor!.id);
      run(db, 'UPDATE stock SET units = units + 1, updated_at = ? WHERE bank_id = ? AND blood_type = ?', time, user.bank_id, donor!.blood_type);
    });
    return { ok: true };
  }],

  ['POST', 'staff/broadcast', 'staff', async ({ db, config, user, body }) => {
    const input = parse(schemas.broadcast, body);
    limit(`broadcast:${user.id}`, 5, 60);
    const donors = all(db, "SELECT id, phone, email, blood_type FROM users WHERE role = 'donor' AND active = 1 AND available = 1")
      .filter((d) => !input.bloodType || d.blood_type === (input.bloodType as BloodType));
    const message = `${user.bank_name}: ${input.message}`;
    transaction(db, () => {
      for (const d of donors) insert(db, 'alerts', { donor_id: d.id, message, created_at: now() });
    });
    const delivery = await notify(config, donors as any, 'Message from your blood bank', message);
    return { notified: donors.length, delivery };
  }],

  // ---- admin ----
  ['GET', 'admin/summary', 'admin', ({ db }) => {
    const count = (sql: string) => get(db, `SELECT COUNT(*) AS n FROM ${sql}`)!.n;
    return {
      users: count('users'), donors: count("users WHERE role = 'donor'"), banks: count('banks'),
      donations: count('donations'), openRequests: count("requests WHERE status = 'open'"),
    };
  }],
  ['GET', 'admin/users', 'admin', ({ db }) => ({ users: all(db, `${USER_SQL} ORDER BY u.role, u.name`).map(toUser) })],
  ['POST', 'admin/banks/:id', 'admin', ({ db, body, params }) => {
    const { status } = parse(schemas.bankStatus, body);
    if (!run(db, 'UPDATE banks SET status = ? WHERE id = ?', status, params[0]).changes) fail(404, 'Blood bank not found.');
    return { ok: true };
  }],
  ['POST', 'admin/users/:id', 'admin', ({ db, user, body, params }) => {
    const { active } = parse(schemas.active, body);
    if (params[0] === user.id) fail(409, 'You cannot deactivate your own account.');
    if (!run(db, 'UPDATE users SET active = ? WHERE id = ?', active ? 1 : 0, params[0]).changes) fail(404, 'User not found.');
    if (!active) run(db, 'DELETE FROM sessions WHERE user_id = ?', params[0]);
    return { ok: true };
  }],
];

// ---- dispatcher ----
const SESSION_DAYS = 7;
const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

function match(method: string, path: string) {
  for (const route of routes) {
    if (route[0] !== method) continue;
    const found = path.match(new RegExp(`^${route[1].replace(':id', '(\\d+)')}$`));
    if (found) return { route, params: found.slice(1).map(Number) };
  }
  return null;
}

export async function handle(context: Context, request: Request): Promise<Response> {
  const { db } = context;
  const url = new URL(request.url);
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  try {
    const found = match(request.method, url.pathname.replace(/^\/api\//, ''));
    if (!found) fail(404, 'Not found.');
    const [method, , access, handler] = found!.route;

    let body: unknown = {};
    if (method !== 'GET') {
      // Browsers cannot send JSON cross-site without a preflight, and the origin must match.
      if (!request.headers.get('content-type')?.startsWith('application/json')) fail(415, 'Send JSON.');
      const origin = request.headers.get('origin');
      if (origin && new URL(origin).host !== request.headers.get('host')) fail(403, 'Cross-site request blocked.');
      const raw = await request.text();
      if (raw.length > 10000) fail(413, 'Request is too large.');
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        fail(400, 'Invalid JSON.');
      }
    }

    const token = request.headers.get('cookie')?.match(/(?:^|;\s*)session=([a-f0-9]{64})/)?.[1];
    const user = token
      ? get(db, `SELECT u.*, b.name AS bank_name, b.status AS bank_status FROM sessions s
          JOIN users u ON u.id = s.user_id LEFT JOIN banks b ON b.id = u.bank_id
          WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`, sha256(token), Date.now())
      : undefined;

    if (access !== 'public') {
      if (!user) fail(401, 'Please sign in.');
      if (access !== 'any' && user!.role !== access) fail(403, 'Your account cannot do that.');
      if (user!.role === 'staff' && user!.bank_status !== 'approved') fail(403, 'Your blood bank is waiting for approval or has been suspended.');
    }

    const secure = url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https' ? '; Secure' : '';
    const cookie = (value: string, age: number) =>
      headers.set('Set-Cookie', `session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`);

    const data = await handler({
      ...context,
      user: user!,
      body,
      params: found!.params,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local',
      startSession(id) {
        const fresh = crypto.randomBytes(32).toString('hex');
        run(db, 'DELETE FROM sessions WHERE expires_at < ?', Date.now());
        insert(db, 'sessions', { token_hash: sha256(fresh), user_id: id, expires_at: Date.now() + SESSION_DAYS * 86400000 });
        cookie(fresh, SESSION_DAYS * 86400);
      },
      endSession() {
        if (token) run(db, 'DELETE FROM sessions WHERE token_hash = ?', sha256(token));
        cookie('', 0);
      },
    });
    return Response.json(data, { headers });
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status, headers });
    console.error(error);
    return Response.json({ error: 'Something went wrong. Please try again.' }, { status: 500, headers });
  }
}
