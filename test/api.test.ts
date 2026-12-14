import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handle } from '../lib/server/api.ts';
import { loadConfig } from '../lib/server/config.ts';
import { openDatabase } from '../lib/server/db.ts';
import { widenDueRequests } from '../lib/server/matching.ts';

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

// Degrees of latitude north of the Egmore test hospital.
const north = (km: number) => ({ lat: 13.0721 + km / 111.2, lng: 80.2592 });
const hospital = { urgency: 'Critical', hospital: 'General Hospital', ...north(0) };

test('a nearby donor is alerted at 1 km and only responders are revealed', async () => {
  const priya = await signIn('priya@demo.example');
  await priya('donor/location', north(0.9));
  const requester = await signIn('donor@test.com');
  const input = { ...hospital, bloodType: 'O+' };
  const sent = await requester('donor/requests', input);
  assert.equal(sent.data.notified, 1);
  assert.equal(sent.data.radiusKm, 1);
  assert.equal(sent.data.delivery.mode, 'simulated');
  assert.equal((await requester('donor/requests', input)).status, 409);

  const { alerts } = (await priya('donor/summary')).data;
  assert.equal((await priya(`donor/alerts/${alerts[0].id}`, { response: 'accepted' })).status, 200);
  assert.match((await requester('donor/summary')).data.alerts[0].message, /Donor found: Priya Raman/);

  // An accepted request is never widened.
  await widenDueRequests(context, Date.now() + 86400000);
  const [request] = (await requester('donor/requests')).data.requests;
  assert.equal(request.radiusKm, 1);
  assert.equal(request.responders[0].name, 'Priya Raman');
  assert.equal((await priya(`requests/${request.id}/status`, { status: 'cancelled' })).status, 403);
  assert.equal((await requester(`requests/${request.id}/status`, { status: 'fulfilled' })).status, 200);
});

test('the search widens at once when empty, then again after waiting', async () => {
  const priya = await signIn('priya@demo.example');
  await priya('donor/location', north(2));
  const joni = await signIn('donor@test.com');
  await joni('donor/location', north(4));

  const seeker = await signIn('farhan@demo.example');
  const sent = await seeker('donor/requests', { ...hospital, bloodType: 'O+' });
  assert.equal(sent.data.radiusKm, 3);
  assert.equal(sent.data.notified, 1);

  assert.equal(await widenDueRequests(context, Date.now() + 60000), 0); // too soon
  assert.equal(await widenDueRequests(context, Date.now() + 6 * 60000), 1);
  const [request] = (await seeker('donor/requests')).data.requests;
  assert.equal(request.radiusKm, 5);
  assert.equal(request.notified, 2); // Priya is not alerted twice
});

test('the seeker is told when nobody is within the widest radius', async () => {
  const priya = await signIn('priya@demo.example');
  await priya('donor/location', north(20));
  const seeker = await signIn('meena@demo.example');
  const sent = await seeker('donor/requests', { ...hospital, bloodType: 'O-' });
  assert.equal(sent.data.notified, 0);
  assert.equal(sent.data.radiusKm, 10);
  assert.match(sent.data.message, /No more O- compatible donors/);
  assert.match((await seeker('donor/summary')).data.alerts[0].message, /within 10 km/);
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
