'use client';

import { api, Badge, Empty, Loading, PageHeader, Stat, useAction, useApi } from '@/components/ui';
import type { Bank } from '@/lib/domain';

export default function Overview() {
  const stats = useApi<Record<string, number>>('admin/summary');
  const banks = useApi<{ banks: Bank[] }>('banks');
  const { busy, act, toast } = useAction();
  if (!stats.data || !banks.data) return <Loading error={stats.error || banks.error} />;

  const setStatus = (bank: Bank, status: 'approved' | 'suspended') =>
    act(async () => {
      await api(`admin/banks/${bank.id}`, { status });
      toast(`${bank.name} is now ${status}.`);
      await Promise.all([banks.reload(), stats.reload()]);
    });

  const sorted = [...banks.data.banks].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending'));

  return (
    <>
      <PageHeader title="Overview">Verify blood banks before they can manage stock or contact donors.</PageHeader>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Stat label="Users" value={stats.data.users} />
        <Stat label="Donors" value={stats.data.donors} />
        <Stat label="Blood banks" value={stats.data.banks} />
        <Stat label="Donations" value={stats.data.donations} />
        <Stat label="Open requests" value={stats.data.openRequests} />
      </div>

      <h2 className="mt-8 mb-3 font-bold">Blood banks</h2>
      {sorted.length === 0 && <Empty>No blood banks registered.</Empty>}
      <ul className="space-y-3">
        {sorted.map((b) => (
          <li key={b.id} className="card flex flex-wrap items-center gap-3">
            <div className="mr-auto">
              <p className="font-semibold">{b.name}</p>
              <p className="text-sm text-slate-500">License {b.license} · {b.address} · {b.phone}</p>
            </div>
            <Badge tone={b.status === 'approved' ? 'green' : b.status === 'pending' ? 'amber' : 'red'}>{b.status}</Badge>
            {b.status !== 'approved' && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setStatus(b, 'approved')}>Approve</button>}
            {b.status !== 'suspended' && <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setStatus(b, 'suspended')}>Suspend</button>}
          </li>
        ))}
      </ul>
    </>
  );
}
