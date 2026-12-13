'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import DonorFields from '@/components/DonorFields';
import { api, AreaSelect, Field, formValues, useAction, useApi } from '@/components/ui';
import type { User } from '@/lib/domain';

type Mode = 'login' | 'donor' | 'bank';

export default function Home() {
  const router = useRouter();
  const me = useApi<{ user: User | null }>('me');
  const meta = useApi<{ demo: boolean }>('meta');
  const [mode, setMode] = useState<Mode>('login');
  const { busy, act, toast } = useAction();

  useEffect(() => {
    if (me.data?.user) router.replace(`/${me.data.user.role}`);
  }, [me.data, router]);

  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event);
    act(async () => {
      if (mode === 'bank') {
        const { username } = await api<{ username: string }>('auth/register-bank', values);
        toast(`Registered. Your staff ID is ${username}. An administrator will review your license.`);
        setMode('login');
        return;
      }
      const { user } = await api<{ user: User }>(mode === 'login' ? 'auth/login' : 'auth/register-donor', values);
      router.replace(`/${user.role}`);
    });
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <section className="flex flex-col justify-center bg-gradient-to-br from-brand-600 to-brand-700 p-8 text-white lg:p-16">
        <p className="text-xl font-extrabold">BloodConnect</p>
        <h1 className="mt-6 max-w-md text-4xl leading-tight font-bold lg:text-5xl">The right donor, close by, when it counts.</h1>
        <p className="mt-4 max-w-md text-brand-100">Find blood bank stock, raise an emergency request and reach compatible donors near the hospital.</p>
      </section>

      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1" role="tablist">
            {([['login', 'Sign in'], ['donor', 'Join as donor'], ['bank', 'Register bank']] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
                className={`rounded-lg px-2 py-2 text-sm font-semibold transition ${mode === id ? 'bg-white shadow-sm' : 'text-slate-500'}`}>
                {label}
              </button>
            ))}
          </div>

          <form key={mode} onSubmit={submit} className="fade-in grid gap-4 sm:grid-cols-2">
            {mode === 'login' && (
              <>
                <Field label="Email, phone or staff ID" wide><input className="input" name="identifier" autoComplete="username" required /></Field>
                <Field label="Password" wide><input className="input" name="password" type="password" autoComplete="current-password" required /></Field>
              </>
            )}
            {mode === 'donor' && <DonorFields />}
            {mode === 'bank' && (
              <>
                <Field label="Blood bank name" wide><input className="input" name="bankName" required /></Field>
                <Field label="License number"><input className="input" name="license" required /></Field>
                <Field label="Contact person"><input className="input" name="name" required /></Field>
                <Field label="Phone"><input className="input" name="phone" type="tel" required /></Field>
                <Field label="Email"><input className="input" name="email" type="email" required /></Field>
                <Field label="Area"><AreaSelect placeholder="Select" required /></Field>
                <Field label="Address"><input className="input" name="address" required /></Field>
                <Field label="Password (8 characters or more)" wide><input className="input" name="password" type="password" minLength={8} autoComplete="new-password" required /></Field>
              </>
            )}
            <button className="btn btn-primary sm:col-span-2" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'donor' ? 'Create donor account' : 'Register blood bank'}
            </button>
          </form>

          {mode === 'login' && meta.data?.demo && (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 p-4 text-xs leading-6 text-slate-500">
              <strong className="text-slate-700">Demo accounts</strong><br />
              Donor: donor@test.com / password123<br />
              Staff: staff001 / admin123<br />
              Admin: admin / admin123
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
