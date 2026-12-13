'use client';

import type { FormEvent } from 'react';
import RequestCard from '@/components/RequestCard';
import { useUser } from '@/components/Shell';
import { api, AreaSelect, BloodSelect, Empty, Field, formValues, Loading, PageHeader, Select, useAction, useApi } from '@/components/ui';
import { URGENCIES, type BloodRequest } from '@/lib/domain';

export default function Emergency() {
  const { user } = useUser();
  const { data, error, reload } = useApi<{ requests: BloodRequest[] }>('donor/requests');
  const { busy, act, toast } = useAction();

  function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const values = formValues(event);
    if (!window.confirm(`Send a ${values.urgency.toLowerCase()} alert for ${values.bloodType} to donors within ${values.radiusKm} km of ${values.locality}?`)) return;
    act(async () => {
      const { notified, delivery } = await api('donor/requests', values);
      const test = delivery.mode === 'simulated' ? ' (test mode: no messages were sent)' : '';
      toast(notified ? `Alerted ${notified} compatible donor${notified === 1 ? '' : 's'}${test}.` : 'Request saved, but no eligible donors are in range. Try a wider radius or call a blood bank.');
      form.reset();
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Emergency request">We alert eligible, compatible donors near the hospital. Always call a blood bank too.</PageHeader>
      <form onSubmit={submit} className="card grid gap-4 sm:grid-cols-2">
        <Field label="Blood type needed"><BloodSelect placeholder="Select" required /></Field>
        <Field label="Urgency"><Select name="urgency" options={URGENCIES} /></Field>
        <Field label="Hospital name"><input className="input" name="hospital" required /></Field>
        <Field label="Hospital area"><AreaSelect placeholder="Select" defaultValue={user.locality ?? ''} required /></Field>
        <Field label="Alert donors within">
          <select className="input" name="radiusKm" defaultValue="10">
            {[2, 5, 10, 25].map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </Field>
        <Field label="Note (optional)"><input className="input" name="note" maxLength={300} placeholder="Ward, timing, contact person" /></Field>
        <button className="btn btn-primary sm:col-span-2" disabled={busy}>{busy ? 'Sending…' : 'Send alert'}</button>
      </form>

      <h2 className="mt-8 mb-3 font-bold">Your requests</h2>
      {!data ? <Loading error={error} /> : data.requests.length === 0 ? <Empty>You have not raised any requests.</Empty> : (
        <ul className="space-y-3">{data.requests.map((r) => <RequestCard key={r.id} request={r} onChange={reload} />)}</ul>
      )}
    </>
  );
}
