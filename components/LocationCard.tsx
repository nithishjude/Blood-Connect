'use client';

import { useEffect } from 'react';
import { ALERT_RADII_KM, ALERT_RADIUS_M } from '@/lib/domain';
import { useUser } from './Shell';
import { api, currentPosition, date, useAction } from './ui';

export default function LocationCard() {
  const { user, reload } = useUser();
  const { busy, act, toast } = useAction();

  const update = async () => {
    const { lat, lng, accuracy } = await currentPosition();
    await api('donor/location', { lat, lng });
    await reload();
    return accuracy;
  };

  // Keep a saved location fresh, but only if the donor has already allowed location access.
  useEffect(() => {
    if (!user.hasLocation) return;
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((p) => (p.state === 'granted' ? update() : undefined))
      .catch(() => {});
  }, []);

  const save = () =>
    act(async () => {
      const accuracy = await update();
      toast(accuracy > ALERT_RADIUS_M ? `Saved, but your device is only accurate to ${accuracy} m. A phone with GPS works better.` : 'Location saved.');
    });

  return (
    <div className={`card flex flex-wrap items-center gap-3 ${user.hasLocation ? '' : 'border-brand-500'}`}>
      <p className="mr-auto max-w-xl text-sm text-slate-600">
        {user.hasLocation
          ? `You are alerted to requests near your saved location: within ${ALERT_RADII_KM[0]} km first, and up to ${ALERT_RADII_KM.at(-1)} km if nobody closer accepts.${user.locationAt ? ` Updated ${date(user.locationAt)}.` : ''}`
          : 'Save your location to receive emergency alerts. Without it, nobody nearby can reach you.'}
      </p>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={save}>{user.hasLocation ? 'Update location' : 'Save my location'}</button>
    </div>
  );
}
