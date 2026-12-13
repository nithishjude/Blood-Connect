'use client';

import Link from 'next/link';
import LocationCard from '@/components/LocationCard';
import { useUser } from '@/components/Shell';
import { api, Badge, date, Empty, Loading, PageHeader, Stat, useAction, useApi } from '@/components/ui';
import type { Alert, Donation } from '@/lib/domain';

export default function DonorHome() {
  const { user } = useUser();
  const { data, error, reload } = useApi<{ donations: Donation[]; alerts: Alert[] }>('donor/summary');
  const { busy, act, toast } = useAction();
  if (!data) return <Loading error={error} />;

  const respond = (id: number, response: 'accepted' | 'declined') =>
    act(async () => {
      await api(`donor/alerts/${id}`, { response });
      toast(response === 'accepted' ? 'Thank you. The requester can now see your contact details.' : 'Response saved.');
      await reload();
    });

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`}>Blood type {user.bloodType} · {user.locality}</PageHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Reward points" value={user.points} />
        <Stat label="Donations recorded" value={data.donations.length} />
        <Stat label="Eligibility" value={user.nextEligibleAt ? 'Resting' : 'Ready'}
          hint={user.nextEligibleAt ? `You can donate again on ${date(user.nextEligibleAt)}` : user.available ? 'You will receive nearby alerts' : 'Alerts are paused in your profile'} />
      </div>

      <div className="mt-4"><LocationCard /></div>

      <Link href="/donor/emergency" className="btn btn-primary mt-4 w-full sm:w-auto">Request blood for an emergency</Link>

      <section className="mt-8">
        <h2 className="mb-3 font-bold">Alerts for you</h2>
        {data.alerts.length === 0 && <Empty>No alerts yet. When someone nearby needs your blood type, it shows up here.</Empty>}
        <ul className="space-y-3">
          {data.alerts.map((a) => (
            <li key={a.id} className="card">
              <p className="text-sm">{a.message}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="mr-auto text-xs text-slate-400">{date(a.createdAt)}</span>
                {a.response && <Badge tone={a.response === 'accepted' ? 'green' : 'slate'}>{a.response === 'accepted' ? 'You offered to help' : 'Declined'}</Badge>}
                {a.requestStatus && a.requestStatus !== 'open' && <Badge>Request closed</Badge>}
                {a.requestStatus === 'open' && (
                  <>
                    <button className="btn btn-primary btn-sm" disabled={busy || a.response === 'accepted'} onClick={() => respond(a.id, 'accepted')}>I can help</button>
                    <button className="btn btn-secondary btn-sm" disabled={busy || a.response === 'declined'} onClick={() => respond(a.id, 'declined')}>Not this time</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {data.donations.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-bold">Donation history</h2>
          <ul className="card divide-y divide-slate-100 text-sm">
            {data.donations.map((d) => (
              <li key={d.id} className="flex justify-between gap-3 py-2"><span>{d.bankName}</span><span className="text-slate-500">{date(d.createdAt)}</span></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
