'use client';

import type { FormEvent } from 'react';
import { useUser } from '@/components/Shell';
import { api, date, Empty, formValues, Loading, PageHeader, Select, useAction, useApi } from '@/components/ui';
import { POINTS_PER_DONATION, REWARDS, type Redemption } from '@/lib/domain';

export default function Rewards() {
  const { user, reload: reloadUser } = useUser();
  const { data, error, reload } = useApi<{ redemptions: Redemption[] }>('donor/summary');
  const { busy, act, toast } = useAction();

  function redeem(reward: string, event: FormEvent<HTMLFormElement>) {
    const { partner } = formValues(event);
    act(async () => {
      const { code } = await api('donor/redeem', { reward, partner });
      toast(`Redeemed. Your code is ${code}.`);
      await Promise.all([reload(), reloadUser()]);
    });
  }

  return (
    <>
      <PageHeader title="Rewards">You have {user.points} points. Each recorded donation earns {POINTS_PER_DONATION}.</PageHeader>
      <div className="grid gap-4 md:grid-cols-2">
        {REWARDS.map((r) => (
          <form key={r.id} className="card flex flex-col gap-3" onSubmit={(e) => redeem(r.id, e)}>
            <h2 className="font-bold">{r.label}</h2>
            <p className="text-sm text-slate-500">{r.cost} points</p>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-600 transition-all duration-500" style={{ width: `${Math.min(100, (user.points / r.cost) * 100)}%` }} />
            </div>
            <Select name="partner" options={r.partners} aria-label="Partner" />
            <button className="btn btn-primary" disabled={busy || user.points < r.cost}>
              {user.points < r.cost ? `${r.cost - user.points} more points needed` : 'Redeem'}
            </button>
          </form>
        ))}
      </div>

      <h2 className="mt-8 mb-3 font-bold">Your codes</h2>
      {!data ? <Loading error={error} /> : data.redemptions.length === 0 ? <Empty>No codes yet.</Empty> : (
        <ul className="card divide-y divide-slate-100 text-sm">
          {data.redemptions.map((c) => (
            <li key={c.id} className="flex flex-wrap justify-between gap-2 py-3">
              <span><strong>{c.reward}</strong> · {c.partner}<br /><span className="text-slate-400">{date(c.createdAt)}</span></span>
              <code className="self-center rounded-lg bg-slate-100 px-3 py-1">{c.code}</code>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
