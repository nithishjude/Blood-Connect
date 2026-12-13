'use client';

import { useEffect, useRef } from 'react';
import { LOCALITIES, type Bank } from '@/lib/domain';

export default function BankMap({ banks, origin }: { banks: Bank[]; origin?: [number, number] }) {
  const element = useRef<HTMLDivElement>(null);
  const key = JSON.stringify([banks.map((b) => b.id), origin]);

  useEffect(() => {
    let map: import('leaflet').Map | undefined;
    let cancelled = false;
    import('leaflet').then(({ default: L }) => {
      if (cancelled || !element.current) return;
      map = L.map(element.current, { scrollWheelZoom: false }).setView(origin ?? [13.04, 80.23], 12);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
      const stacked: Record<string, number> = {};
      for (const bank of banks) {
        const [lat, lng] = LOCALITIES[bank.locality];
        // Offset banks that share a locality so every marker can be clicked.
        const n = (stacked[bank.locality] = (stacked[bank.locality] ?? -1) + 1);
        const label = document.createElement('div');
        label.textContent = `${bank.name}, ${bank.phone}`;
        L.circleMarker([lat + n * 0.0025, lng + n * 0.0025], { radius: 9, color: '#c51f37', fillOpacity: 0.8 }).addTo(map).bindPopup(label);
      }
      const points = banks.map((b) => LOCALITIES[b.locality]);
      if (origin) points.push(origin);
      if (points.length > 1) map.fitBounds(L.latLngBounds(points), { padding: [30, 30], maxZoom: 13 });
      if (origin) L.circleMarker(origin, { radius: 8, color: '#2563eb', fillOpacity: 1 }).addTo(map).bindPopup('You');
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
    // The serialised key covers banks and origin, which are new objects on every refresh.
  }, [key]);

  return <div ref={element} className="h-80 overflow-hidden rounded-2xl border border-slate-200" />;
}
