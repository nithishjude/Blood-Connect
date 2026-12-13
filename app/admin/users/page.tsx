'use client';

import { useState, type FormEvent } from 'react';
import DonorFields from '@/components/DonorFields';
import { useUser } from '@/components/Shell';
import { api, Badge, Empty, formValues, Loading, PageHeader, useAction, useApi } from '@/components/ui';
import type { User } from '@/lib/domain';

export default function Users() {
  const { user: me } = useUser();
  const { data, error, reload } = useApi<{ users: User[] }>('admin/users');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const { busy, act, toast } = useAction();
  if (!data) return <Loading error={error} />;

  const q = query.trim().toLowerCase();
  const users = data.users.filter((u) => `${u.name} ${u.email} ${u.phone} ${u.username} ${u.role} ${u.bankName}`.toLowerCase().includes(q));

  const setActive = (u: User, active: boolean) =>
    act(async () => {
      await api(`admin/users/${u.id}`, { active });
      toast(`${u.name} ${active ? 'reactivated' : 'deactivated'}.`);
      await reload();
    });

  function addDonor(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event);
    act(async () => {
      await api('auth/register-donor', values);
      toast(`${values.name} added.`);
      setAdding(false);
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Users">Search accounts, add donors and control access.</PageHeader>
      <div className="mb-4 flex flex-wrap gap-3">
        <input className="input max-w-md flex-1" type="search" placeholder="Search users" aria-label="Search users" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="btn btn-primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>{adding ? 'Close form' : 'Add donor'}</button>
      </div>

      {adding && (
        <form onSubmit={addDonor} className="card fade-in mb-4 grid gap-4 sm:grid-cols-2">
          <DonorFields />
          <button className="btn btn-primary sm:col-span-2" disabled={busy}>Create donor</button>
        </form>
      )}

      {users.length === 0 ? <Empty>No users match.</Empty> : (
        <ul className="card divide-y divide-slate-100">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="mr-auto">
                <p className="text-sm font-semibold">{u.name}</p>
                <p className="text-xs text-slate-500">{[u.username, u.email, u.phone, u.bankName, u.bloodType].filter(Boolean).join(' · ')}</p>
              </div>
              <Badge>{u.role}</Badge>
              {!u.active && <Badge tone="red">Deactivated</Badge>}
              {u.id !== me.id && (
                <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setActive(u, !u.active)}>{u.active ? 'Deactivate' : 'Reactivate'}</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
