'use client';

import { useEffect, useRef, useState } from 'react';
import type { Alert } from '@/lib/domain';
import { api } from './ui';

// Shows a browser notification for each new alert while the app is open in a tab.
export default function Notifier() {
  const [permission, setPermission] = useState<NotificationPermission>();
  const latest = useRef<number>(undefined);

  useEffect(() => {
    if ('Notification' in window) setPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (permission !== 'granted') return;
    const check = async () => {
      const { alerts } = await api<{ alerts: Alert[] }>('donor/summary');
      const newest = alerts[0]?.id ?? 0;
      if (latest.current !== undefined) {
        for (const a of alerts.filter((x) => x.id > latest.current!)) {
          try {
            new Notification('BloodConnect', { body: a.message, tag: `alert-${a.id}` });
          } catch {
            // Some mobile browsers only allow notifications from a service worker.
          }
        }
      }
      latest.current = newest;
    };
    const safeCheck = () => void check().catch(() => {});
    safeCheck();
    const timer = setInterval(safeCheck, 20000);
    return () => clearInterval(timer);
  }, [permission]);

  if (permission !== 'default') return null;
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-3">
      <p className="mr-auto text-sm text-slate-600">Get a notification when someone needs your blood type or accepts your request.</p>
      <button className="btn btn-secondary btn-sm" onClick={async () => setPermission(await Notification.requestPermission())}>Turn on notifications</button>
    </div>
  );
}
