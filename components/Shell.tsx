'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, type ReactNode } from 'react';
import type { Role, User } from '@/lib/domain';
import Notifier from './Notifier';
import { api, Loading, useApi } from './ui';

const NAV: Record<Role, [href: string, label: string][]> = {
  donor: [['/donor', 'Home'], ['/donor/banks', 'Banks'], ['/donor/emergency', 'Emergency'], ['/donor/rewards', 'Rewards'], ['/donor/profile', 'Profile']],
  staff: [['/staff', 'Inventory'], ['/staff/requests', 'Requests'], ['/staff/donors', 'Donors']],
  admin: [['/admin', 'Overview'], ['/admin/users', 'Users']],
};

const UserContext = createContext<{ user: User; reload: () => void } | null>(null);
export const useUser = () => useContext(UserContext)!;

export default function Shell({ role, children }: { role: Role; children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { data, error, reload } = useApi<{ user: User | null }>('me');
  const user = data?.user;

  useEffect(() => {
    if (data && data.user?.role !== role) router.replace(data.user ? `/${data.user.role}` : '/');
  }, [data, role, router]);

  if (!user || user.role !== role) return <main className="mx-auto max-w-5xl p-6"><Loading error={error} /></main>;

  async function signOut() {
    await api('auth/logout', {});
    router.replace('/');
  }

  const links = NAV[role].map(([href, label]) => (
    <Link
      key={href}
      href={href}
      aria-current={path === href ? 'page' : undefined}
      className={`rounded-lg px-3 py-2 text-center text-sm font-medium whitespace-nowrap transition ${path === href ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`}
    >
      {label}
    </Link>
  ));
  const blocked = role === 'staff' && user.bankStatus !== 'approved';

  return (
    <UserContext.Provider value={{ user, reload }}>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-4">
          <Link href={`/${role}`} className="text-lg font-extrabold tracking-tight text-brand-600">BloodConnect</Link>
          <nav className="hidden gap-1 md:flex">{links}</nav>
          <span className="ml-auto truncate text-sm text-slate-500">{role === 'staff' ? user.bankName : user.name}</span>
          <button className="btn btn-secondary btn-sm" onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main className="fade-in mx-auto max-w-5xl px-4 pt-6 pb-28 md:pb-12" key={path}>
        {blocked ? (
          <div className="card mx-auto max-w-lg text-center">
            <h1 className="text-xl font-bold">{user.bankStatus === 'suspended' ? 'Blood bank suspended' : 'Waiting for approval'}</h1>
            <p className="mt-2 text-sm text-slate-500">
              {user.bankStatus === 'suspended' ? 'Contact an administrator.' : 'An administrator needs to verify your license before you can use the staff tools.'}
            </p>
          </div>
        ) : (
          <>
            {role === 'donor' && <Notifier />}
            {children}
          </>
        )}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-slate-200 bg-white p-2 md:hidden">{links}</nav>
    </UserContext.Provider>
  );
}
