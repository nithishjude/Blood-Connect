'use client';

import type { BloodRequest } from '@/lib/domain';
import { api, Badge, date, useAction } from './ui';

export default function RequestCard({ request: r, onChange }: { request: BloodRequest; onChange: () => unknown }) {
  const { busy, act, toast } = useAction();
  const close = (status: 'fulfilled' | 'cancelled') =>
    act(async () => {
      await api(`requests/${r.id}/status`, { status });
      toast(`Request marked ${status}.`);
      await onChange();
    });

  return (
    <li className="card">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="red">{r.bloodType}</Badge>
        <Badge tone={r.urgency === 'Critical' ? 'red' : r.urgency === 'Urgent' ? 'amber' : 'slate'}>{r.urgency}</Badge>
        <Badge tone={r.status === 'open' ? 'green' : 'slate'}>{r.status}</Badge>
        <span className="ml-auto text-xs text-slate-400">{date(r.createdAt)}</span>
      </div>
      <p className="mt-2 font-semibold">{r.hospital}, {r.locality}</p>
      {r.note && <p className="text-sm text-slate-500">{r.note}</p>}
      <p className="mt-1 text-sm text-slate-500">
        {r.requesterPhone ? <>Requested by {r.requester} (<a className="underline" href={`tel:${r.requesterPhone}`}>{r.requesterPhone}</a>) · </> : null}
        {r.notified ? `${r.notified} alerted within ${r.radiusKm} km · ${r.accepted} offered to help` : `No donor found within ${r.radiusKm} km`}
        {r.nextWidenAt && ` · search widens at ${new Date(r.nextWidenAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`}
      </p>
      {r.responders.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {r.responders.map((d) => (
            <li key={d.phone}>{d.name} ({d.bloodType}) · <a className="font-semibold text-brand-600 underline" href={`tel:${d.phone}`}>{d.phone}</a></li>
          ))}
        </ul>
      )}
      {r.status === 'open' && (
        <div className="mt-3 flex gap-2">
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => close('fulfilled')}>Mark fulfilled</button>
          <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => close('cancelled')}>Cancel request</button>
        </div>
      )}
    </li>
  );
}
