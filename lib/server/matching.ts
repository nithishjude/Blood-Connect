import type { DatabaseSync } from 'node:sqlite';
import { ALERT_RADII_KM, distanceMeters, donorTypesFor, nextEligibleDate, WIDEN_AFTER_MINUTES, type BloodType } from '../domain.ts';
import type { Config } from './config.ts';
import { all, get, insert, now, run, transaction, type Row } from './db.ts';
import { notify, type Delivery } from './notify.ts';

export type Context = { db: DatabaseSync; config: Config };

// Eligible, compatible donors inside the radius who have not been alerted for this request yet.
function findDonors(db: DatabaseSync, request: Row, radiusKm: number) {
  const types = donorTypesFor(request.blood_type as BloodType);
  return all(
    db,
    `SELECT id, phone, email, lat, lng, last_donation_at FROM users
     WHERE role = 'donor' AND active = 1 AND available = 1 AND lat IS NOT NULL AND id <> ?
     AND blood_type IN (${types.map(() => '?').join(',')})
     AND id NOT IN (SELECT donor_id FROM alerts WHERE request_id = ?)`,
    request.requester_id, ...types, request.id,
  )
    .filter((d) => !nextEligibleDate(d.last_donation_at))
    .map((d) => ({ ...d, metres: distanceMeters([request.lat, request.lng], [d.lat, d.lng]) }))
    .filter((d) => d.metres <= radiusKm * 1000)
    .sort((a, b) => a.metres - b.metres)
    .slice(0, 100) as Row[];
}

/**
 * Moves a request to the first radius that has new donors (or the largest one), starting at `from`.
 * The database work is synchronous so two callers can never alert the same donors twice.
 */
export async function alertDonors({ db, config }: Context, requestId: number, from: number, time = Date.now()) {
  const step = transaction(db, () => {
    const request = get(db, "SELECT * FROM requests WHERE id = ? AND status = 'open'", requestId);
    if (!request) return null;
    let index = from;
    let donors = findDonors(db, request, ALERT_RADII_KM[index]);
    while (!donors.length && index < ALERT_RADII_KM.length - 1) donors = findDonors(db, request, ALERT_RADII_KM[++index]);

    const radiusKm = ALERT_RADII_KM[index];
    const wait = config.widenAfterSeconds ?? WIDEN_AFTER_MINUTES[request.urgency as keyof typeof WIDEN_AFTER_MINUTES] * 60;
    const next = index < ALERT_RADII_KM.length - 1 ? new Date(time + wait * 1000).toISOString() : null;
    run(db, 'UPDATE requests SET radius_km = ?, next_widen_at = ? WHERE id = ?', radiusKm, next, requestId);

    const message = `${request.urgency} need for ${request.blood_type} blood at ${request.hospital}.` +
      `${request.note ? ` ${request.note}` : ''} Sign in to BloodConnect to respond.`;
    for (const d of donors) insert(db, 'alerts', { request_id: requestId, donor_id: d.id, message, created_at: now() });
    return { request, donors, radiusKm, message };
  });
  if (!step) return null;

  const { request, donors, radiusKm, message } = step;
  const delivery: Delivery = await notify(config, donors as any, `${request.blood_type} blood needed`, message);

  const count = `${donors.length} compatible donor${donors.length === 1 ? '' : 's'}`;
  let outcome = donors.length
    ? `${count} within ${radiusKm} km of ${request.hospital} ${donors.length === 1 ? 'has' : 'have'} been alerted. You will be told when someone accepts.`
    : `No more ${request.blood_type} compatible donors are available within ${radiusKm} km of ${request.hospital}. Please call a blood bank.`;
  if (donors.length && delivery.mode === 'live' && delivery.sms + delivery.email === 0) {
    outcome += ' SMS and email could not be delivered, so donors will see this only when they open the app. Please also call a blood bank.';
  }
  insert(db, 'alerts', { donor_id: request.requester_id, message: outcome, created_at: now() });
  const seeker = get(db, 'SELECT phone, email FROM users WHERE id = ?', request.requester_id)!;
  await notify(config, [seeker as any], 'Your blood request', outcome);
  return { notified: donors.length, radiusKm, message: outcome, delivery };
}

// Widens every open request that has waited long enough without anyone accepting.
export async function widenDueRequests(context: Context, time = Date.now()) {
  const due = all(
    context.db,
    `SELECT id, radius_km FROM requests r WHERE status = 'open' AND next_widen_at <= ?
     AND NOT EXISTS (SELECT 1 FROM alerts a WHERE a.request_id = r.id AND a.response = 'accepted')`,
    new Date(time).toISOString(),
  );
  for (const r of due) {
    const next = ALERT_RADII_KM.findIndex((km) => km > r.radius_km);
    if (next >= 0) await alertDonors(context, r.id, next, time);
  }
  return due.length;
}
