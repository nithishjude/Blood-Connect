'use client';

import { useState } from 'react';
import BankMap from '@/components/BankMap';
import { useUser } from '@/components/Shell';
import { AreaSelect, Badge, BloodSelect, Empty, Field, Loading, PageHeader, stockTone, useAction, useApi } from '@/components/ui';
import { BLOOD_TYPES, distanceKm, LOCALITIES, type Bank } from '@/lib/domain';

export default function Banks() {
  const { user } = useUser();
  const { data, error } = useApi<{ banks: Bank[] }>('banks');
  const [type, setType] = useState('');
  const [area, setArea] = useState(user.locality ?? '');
  const [radius, setRadius] = useState(0);
  const [position, setPosition] = useState<[number, number]>();
  const { busy, act } = useAction();
  if (!data) return <Loading error={error} />;

  const origin = position ?? LOCALITIES[area];
  const results = data.banks
    .map((bank) => ({ bank, km: origin ? distanceKm(origin, LOCALITIES[bank.locality]) : null }))
    .filter(({ bank, km }) => (!type || bank.stock[type as keyof Bank['stock']] > 0) && (!radius || km === null || km <= radius))
    .sort((a, b) => (a.km ?? 0) - (b.km ?? 0));

  const locate = () =>
    act(
      () =>
        new Promise<void>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(
            (p) => (setPosition([p.coords.latitude, p.coords.longitude]), resolve()),
            () => reject(new Error('Location is unavailable. Choose an area instead.')),
            { timeout: 8000 },
          ),
        ),
    );

  return (
    <>
      <PageHeader title="Blood banks">Live stock from verified banks. Distances are approximate, by area.</PageHeader>
      <div className="card mb-4 grid gap-4 sm:grid-cols-4">
        <Field label="Blood type in stock"><BloodSelect placeholder="Any" value={type} onChange={(e) => setType(e.target.value)} /></Field>
        <Field label="Near"><AreaSelect placeholder="Anywhere" value={position ? '' : area} onChange={(e) => (setPosition(undefined), setArea(e.target.value))} /></Field>
        <Field label="Distance">
          <select className="input" value={radius} onChange={(e) => setRadius(Number(e.target.value))}>
            <option value={0}>Any distance</option>
            {[2, 5, 10, 25].map((r) => <option key={r} value={r}>Within {r} km</option>)}
          </select>
        </Field>
        <button className="btn btn-secondary self-end" disabled={busy} onClick={locate}>{position ? 'Using your location' : 'Use my location'}</button>
      </div>

      <BankMap banks={results.map((r) => r.bank)} origin={origin} />

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {results.map(({ bank, km }) => (
          <article key={bank.id} className="card">
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-bold">{bank.name}</h2>
              {km !== null && <Badge>{km} km</Badge>}
            </div>
            <p className="mt-1 text-sm text-slate-500">{bank.address}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {BLOOD_TYPES.filter((t) => !type || t === type).map((t) => <Badge key={t} tone={stockTone(bank.stock[t])}>{t}: {bank.stock[t]}</Badge>)}
            </div>
            <a className="btn btn-primary btn-sm mt-4" href={`tel:${bank.phone}`}>Call {bank.phone}</a>
          </article>
        ))}
      </div>
      {results.length === 0 && <Empty>No blood banks match. Widen the distance or choose another blood type.</Empty>}
    </>
  );
}
