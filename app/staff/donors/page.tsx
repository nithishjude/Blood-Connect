'use client';

import { useState, type FormEvent } from 'react';
import { api, Badge, BloodSelect, date, Empty, Field, formValues, Loading, PageHeader, useAction, useApi } from '@/components/ui';
import type { User } from '@/lib/domain';

export default function Donors() {
  const { data, error, reload } = useApi<{ donors: User[] }>('staff/donors');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const { busy, act, toast } = useAction();
  if (!data) return <Loading error={error} />;

  const q = query.trim().toLowerCase();
  const donors = data.donors.filter((d) => (!type || d.bloodType === type) && `${d.name} ${d.phone} ${d.email} ${d.locality}`.toLowerCase().includes(q));

  const record = (donor: User) => {
    if (!window.confirm(`Record a 1 unit ${donor.bloodType} donation from ${donor.name}?`)) return;
    act(async () => {
      await api(`staff/donations/${donor.id}`, {});
      toast(`Donation recorded. ${donor.name} earned points and stock went up.`);
      await reload();
    });
  };

  function broadcast(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const values = formValues(event);
    if (!window.confirm(`Message all available ${values.bloodType || ''} donors?`)) return;
    act(async () => {
      const { notified, delivery } = await api('staff/broadcast', values);
      toast(`Sent to ${notified} donor${notified === 1 ? '' : 's'}${delivery.mode === 'simulated' ? ' inside the app (test mode: no SMS or email)' : ''}.`);
      form.reset();
    });
  }

  return (
    <>
      <PageHeader title="Donors">Record donations and send messages.</PageHeader>
      <form onSubmit={broadcast} className="card mb-4 grid items-end gap-4 sm:grid-cols-[10rem_1fr_auto]">
        <Field label="Send to"><BloodSelect placeholder="All donors" /></Field>
        <Field label="Message"><input className="input" name="message" maxLength={300} placeholder="Donation camp this Saturday, 9 am" required /></Field>
        <button className="btn btn-primary" disabled={busy}>Send message</button>
      </form>

      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_10rem]">
        <input className="input" type="search" placeholder="Search name, phone, email or area" aria-label="Search donors" value={query} onChange={(e) => setQuery(e.target.value)} />
        <BloodSelect placeholder="All types" aria-label="Filter by blood type" value={type} onChange={(e) => setType(e.target.value)} />
      </div>

      {donors.length === 0 ? <Empty>No donors match.</Empty> : (
        <ul className="space-y-3">
          {donors.map((d) => (
            <li key={d.id} className="card flex flex-wrap items-center gap-3">
              <div className="mr-auto">
                <p className="font-semibold">{d.name} <Badge tone="red">{d.bloodType}</Badge></p>
                <p className="text-sm text-slate-500">{d.locality} · <a className="underline" href={`tel:${d.phone}`}>{d.phone}</a> · {d.email}</p>
              </div>
              {d.nextEligibleAt ? <Badge tone="amber">Eligible {date(d.nextEligibleAt)}</Badge> : !d.available && <Badge>Unavailable</Badge>}
              <button className="btn btn-secondary btn-sm" disabled={busy || !!d.nextEligibleAt} onClick={() => record(d)}>Record donation</button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
