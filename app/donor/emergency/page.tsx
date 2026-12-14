'use client';

import { useState, type FormEvent } from 'react';
import RequestCard from '@/components/RequestCard';
import { api, BloodSelect, currentPosition, Empty, Field, formValues, Loading, PageHeader, Select, useAction, useApi } from '@/components/ui';
import { ALERT_RADII_KM, ALERT_RADIUS_M, URGENCIES, type BloodRequest } from '@/lib/domain';

export default function Emergency() {
  const [point, setPoint] = useState<{ lat: number; lng: number; accuracy: number }>();
  const { data, error, reload } = useApi<{ requests: BloodRequest[] }>('donor/requests');
  const { busy, act, toast } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const values = formValues(event);
    if (!point) return toast('Share the pickup location first.', 'error');
    if (!window.confirm(`Send a ${values.urgency.toLowerCase()} alert for ${values.bloodType} to nearby donors?`)) return;
    act(async () => {
      const { notified, message, delivery } = await api('donor/requests', { ...values, lat: point.lat, lng: point.lng });
      const test = delivery.mode === 'simulated' ? ' (Test mode: no SMS or email was sent.)' : '';
      toast(message + test, notified ? 'success' : 'error');
      form.reset();
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Emergency request">We alert eligible, compatible donors within {ALERT_RADII_KM[0]} km, widen up to {ALERT_RADII_KM.at(-1)} km if nobody accepts, and keep you told. Always call a blood bank too.</PageHeader>
      <form onSubmit={submit} className="card grid gap-4 sm:grid-cols-2">
        <Field label="Blood type needed"><BloodSelect placeholder="Select" required /></Field>
        <Field label="Urgency"><Select name="urgency" options={URGENCIES} /></Field>
        <Field label="Hospital name" wide><input className="input" name="hospital" required /></Field>
        <div className="rounded-xl bg-slate-100 p-3 sm:col-span-2">
          <div className="flex flex-wrap items-center gap-3">
            <p className="mr-auto text-sm text-slate-600">
              {point ? `Location captured, accurate to about ${point.accuracy} m.` : 'Stand at the hospital or pickup point, then share your location.'}
            </p>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(async () => setPoint(await currentPosition()))}>
              {point ? 'Refresh location' : 'Use my current location'}
            </button>
          </div>
          {point && point.accuracy > ALERT_RADIUS_M && <p className="mt-2 text-sm text-brand-700">This is less precise than the {ALERT_RADIUS_M / 1000} km search radius. Use a phone with GPS if you can.</p>}
        </div>
        <Field label="Note (optional)" wide><input className="input" name="note" maxLength={300} placeholder="Ward, timing, contact person" /></Field>
        <button className="btn btn-primary sm:col-span-2" disabled={busy}>{busy ? 'Sending…' : 'Send alert'}</button>
      </form>

      <h2 className="mt-8 mb-3 font-bold">Your requests</h2>
      {!data ? <Loading error={error} /> : data.requests.length === 0 ? <Empty>You have not raised any requests.</Empty> : (
        <ul className="space-y-3">{data.requests.map((r) => <RequestCard key={r.id} request={r} onChange={reload} />)}</ul>
      )}
    </>
  );
}
