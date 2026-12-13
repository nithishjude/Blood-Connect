'use client';

import { ALERT_RADIUS_M } from '@/lib/domain';
import { useUser } from './Shell';
import { api, currentPosition, useAction } from './ui';

export default function LocationCard() {
  const { user, reload } = useUser();
  const { busy, act, toast } = useAction();

  const save = () =>
    act(async () => {
      const { lat, lng, accuracy } = await currentPosition();
      await api('donor/location', { lat, lng });
      toast(accuracy > ALERT_RADIUS_M ? `Saved, but your device is only accurate to ${accuracy} m. A phone with GPS works better.` : 'Location saved.');
      reload();
    });

  return (
    <div className={`card flex flex-wrap items-center gap-3 ${user.hasLocation ? '' : 'border-brand-500'}`}>
      <p className="mr-auto max-w-xl text-sm text-slate-600">
        {user.hasLocation
          ? `You get emergency alerts for requests within ${ALERT_RADIUS_M / 1000} km of your saved location.`
          : 'Save your location to receive emergency alerts. Without it, nobody nearby can reach you.'}
      </p>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={save}>{user.hasLocation ? 'Update location' : 'Save my location'}</button>
    </div>
  );
}
