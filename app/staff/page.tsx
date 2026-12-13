'use client';

import type { FormEvent } from 'react';
import { api, Badge, BloodSelect, date, Empty, Field, formValues, Loading, PageHeader, Stat, stockTone, useAction, useApi } from '@/components/ui';
import { BLOOD_TYPES, type Bank, type Donation } from '@/lib/domain';

type Summary = { bank: Bank; openRequests: number; todayDonations: number; recent: Donation[] };

export default function Inventory() {
  const { data, error, reload } = useApi<Summary>('staff/summary');
  const { busy, act, toast } = useAction();
  if (!data) return <Loading error={error} />;
  const { bank } = data;

  function adjust(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget;
    const values = formValues(event);
    const direction = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'remove' ? -1 : 1;
    act(async () => {
      await api('staff/stock', { bloodType: values.bloodType, change: direction * Number(values.units) });
      toast(`${direction > 0 ? 'Added' : 'Removed'} ${values.units} units of ${values.bloodType}.`);
      form.reset();
      await reload();
    });
  }

  const total = Object.values(bank.stock).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="Inventory">{bank.name}</PageHeader>
      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Units in stock" value={total} />
        <Stat label="Low types" value={BLOOD_TYPES.filter((t) => bank.stock[t] <= 10).length} hint="10 units or fewer" />
        <Stat label="Donations today" value={data.todayDonations} />
        <Stat label="Open requests" value={data.openRequests} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BLOOD_TYPES.map((t) => (
          <div key={t} className="card">
            <div className="flex items-center justify-between">
              <span className="text-lg font-bold">{t}</span>
              <Badge tone={stockTone(bank.stock[t])}>{bank.stock[t]} units</Badge>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-600 transition-all duration-500" style={{ width: `${Math.min(100, bank.stock[t] * 2)}%` }} />
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={adjust} className="card mt-4 grid items-end gap-4 sm:grid-cols-4">
        <Field label="Blood type"><BloodSelect placeholder="Select" required /></Field>
        <Field label="Units"><input className="input" name="units" type="number" min={1} max={1000} required /></Field>
        <button className="btn btn-primary" value="add" disabled={busy}>Add to stock</button>
        <button className="btn btn-secondary" value="remove" disabled={busy}>Remove (used or expired)</button>
      </form>

      <h2 className="mt-8 mb-3 font-bold">Recent donations</h2>
      {data.recent.length === 0 ? <Empty>No donations recorded yet. Record one from the Donors page.</Empty> : (
        <ul className="card divide-y divide-slate-100 text-sm">
          {data.recent.map((d) => (
            <li key={d.id} className="flex justify-between gap-3 py-2"><span>{d.donorName} · {d.bloodType}</span><span className="text-slate-500">{date(d.createdAt)}</span></li>
          ))}
        </ul>
      )}
    </>
  );
}
