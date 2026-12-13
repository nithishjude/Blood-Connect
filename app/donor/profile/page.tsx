'use client';

import type { FormEvent } from 'react';
import { useUser } from '@/components/Shell';
import { api, AreaSelect, Field, formValues, PageHeader, useAction } from '@/components/ui';
import { BLOOD_TYPES, CAN_GIVE_TO } from '@/lib/domain';

export default function Profile() {
  const { user, reload } = useUser();
  const { busy, act, toast } = useAction();

  function save(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event);
    act(async () => {
      await api('donor/profile', { ...values, available: values.available === 'on' }, 'PATCH');
      toast('Profile saved.');
      await reload();
    });
  }

  return (
    <>
      <PageHeader title="Profile">{user.email} · Blood type {user.bloodType}</PageHeader>
      <form onSubmit={save} className="card grid gap-4 sm:grid-cols-2">
        <Field label="Full name"><input className="input" name="name" defaultValue={user.name} required /></Field>
        <Field label="Phone"><input className="input" name="phone" defaultValue={user.phone ?? ''} required /></Field>
        <Field label="Age"><input className="input" name="age" type="number" min={18} max={65} defaultValue={user.age ?? ''} required /></Field>
        <Field label="Area"><AreaSelect defaultValue={user.locality ?? ''} required /></Field>
        <Field label="Address" wide><input className="input" name="address" defaultValue={user.address ?? ''} required /></Field>
        <label className="flex items-center gap-3 text-sm sm:col-span-2">
          <input type="checkbox" name="available" defaultChecked={user.available} className="size-4 accent-brand-600" />
          I am available to donate and want to receive alerts
        </label>
        <button className="btn btn-primary sm:col-span-2" disabled={busy}>Save changes</button>
      </form>

      <div className="card mt-4">
        <h2 className="mb-3 font-bold">Who you can donate red cells to</h2>
        <div className="flex flex-wrap gap-2">
          {BLOOD_TYPES.map((t) => {
            const yes = CAN_GIVE_TO[user.bloodType!].includes(t);
            return <span key={t} className={`rounded-lg px-3 py-2 text-sm font-semibold ${yes ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400 line-through'}`}>{t}</span>;
          })}
        </div>
      </div>
    </>
  );
}
