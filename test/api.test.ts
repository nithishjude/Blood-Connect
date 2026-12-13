import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../lib/server/api.ts';
import { loadConfig } from '../lib/server/config.ts';
import { openDatabase } from '../lib/server/db.ts';

const config = { ...loadConfig(), dbPath: ':memory:', seedDemo: true, adminPassword: '', live: false };
const context = { config, db: openDatabase(config) };

function client() {
  let cookie = '';
  return async (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST', headers: Record<string, string> = {}) => {
    const response = await handle(context, new Request(`http://localhost/api/${path}`, {
      method,
      headers: { cookie, host: 'localhost', 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return { status: response.status, data: await response.json() };
  };
}

async function signIn(identifier: string, password = 'password123') {
  const call = client();
  assert.equal((await call('auth/login', { identifier, password })).status, 200);
  return call;
}

test('access control', async () => {
  const anonymous = client();
  assert.equal((await anonymous('banks')).status, 401);
  assert.equal((await anonymous('auth/login', { identifier: 'admin', password: 'wrong' })).status, 401);
  const donor = await signIn('donor@test.com');
  assert.equal((await donor('admin/users')).status, 403);
  assert.equal((await donor('staff/donations/3', {})).status, 403);
  assert.equal((await donor('auth/logout', {}, 'POST', { origin: 'http://evil.example' })).status, 403);
  assert.ok(!JSON.stringify((await donor('me')).data).includes('password'));
});

test('emergency request reaches only donors within 1 km and tells the seeker', async () => {
  const requester = await signIn('donor@test.com');
  const input = { bloodType: 'O+', urgency: 'Critical', hospital: 'General Hospital', lat: 13.0721, lng: 80.2592 };
  const priyaDonor = await signIn('priya@demo.example');
  // About 1.1 km north of the hospital: outside the radius.
  assert.equal((await priyaDonor('donor/location', { lat: 13.082, lng: 80.2592 })).status, 200);
  const seeker = await signIn('farhan@demo.example');
  const none = await seeker('donor/requests', input);
  assert.equal(none.data.notified, 0);
  assert.match(none.data.message, /No O\+ compatible donor/);
  assert.match((await seeker('donor/summary')).data.alerts[0].message, /within 1 km/);
  // About 900 m away: inside.
  await priyaDonor('donor/location', { lat: 13.0802, lng: 80.2592 });
  const sent = await requester('donor/requests', input);
  assert.equal(sent.status, 200);
  assert.equal(sent.data.notified, 1); // only Priya (O-, Egmore) is compatible; the requester is excluded
  assert.equal(sent.data.delivery.mode, 'simulated');
  assert.equal((await requester('donor/requests', input)).status, 409);

  const priya = await signIn('priya@demo.example');
  const { alerts } = (await priya('donor/summary')).data;
  assert.equal((await priya(`donor/alerts/${alerts[0].id}`, { response: 'accepted' })).status, 200);

  const [request] = (await requester('donor/requests')).data.requests;
  assert.equal(request.responders[0].name, 'Priya Raman');
  assert.match((await requester('donor/summary')).data.alerts[0].message, /Donor found: Priya Raman/);
  assert.equal((await priya(`requests/${request.id}/status`, { status: 'cancelled' })).status, 403);
  assert.equal((await requester(`requests/${request.id}/status`, { status: 'fulfilled' })).status, 200);
});

test('donations award points once per 90 days; rewards cannot overdraw', async () => {
  const staff = await signIn('staff001', 'admin123');
  const before = (await staff('staff/summary')).data.bank.stock['A+'];
  const { donors } = (await staff('staff/donors')).data;
  const arun = donors.find((d: any) => d.name === 'Arun Kumar');
  assert.equal((await staff(`staff/donations/${arun.id}`, {})).status, 200);
  assert.equal((await staff(`staff/donations/${arun.id}`, {})).status, 409);
  assert.equal((await staff('staff/summary')).data.bank.stock['A+'], before + 1);
  assert.equal((await staff('staff/stock', { bloodType: 'A+', change: -999 })).status, 409);

  const donor = await signIn('arun@demo.example');
  const redeem = { reward: 'pharmacy', partner: 'MedPlus' };
  assert.equal((await donor('donor/redeem', redeem)).status, 200);
  assert.equal((await donor('donor/redeem', redeem)).status, 409);
});

test('new blood banks need admin approval', async () => {
  const visitor = client();
  const registered = await visitor('auth/register-bank', {
    bankName: 'New Bank', license: 'X-1', name: 'Ravi', email: 'ravi@new.example', phone: '9000000000',
    password: 'longpassword', locality: 'Adyar', address: '1 Road',
  });
  assert.equal(registered.status, 200);
  const staff = await signIn(registered.data.username, 'longpassword');
  assert.equal((await staff('staff/donors')).status, 403);
  const admin = await signIn('admin', 'admin123');
  const bank = (await admin('banks')).data.banks.find((b: any) => b.license === 'X-1');
  assert.equal((await admin(`admin/banks/${bank.id}`, { status: 'approved' })).status, 200);
  assert.equal((await staff('staff/donors')).status, 200);
});

test('registration validates input', async () => {
  const visitor = client();
  const result = await visitor('auth/register-donor', { name: 'A', email: 'bad', phone: '1', password: 'x' });
  assert.equal(result.status, 400);
});
