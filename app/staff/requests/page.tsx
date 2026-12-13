'use client';

import RequestCard from '@/components/RequestCard';
import { Empty, Loading, PageHeader, useApi } from '@/components/ui';
import type { BloodRequest } from '@/lib/domain';

export default function Requests() {
  const { data, error, reload } = useApi<{ requests: BloodRequest[] }>('staff/requests');
  return (
    <>
      <PageHeader title="Emergency requests">Open requests are listed first. This list refreshes on its own.</PageHeader>
      {!data ? <Loading error={error} /> : data.requests.length === 0 ? <Empty>No emergency requests.</Empty> : (
        <ul className="space-y-3">{data.requests.map((r) => <RequestCard key={r.id} request={r} onChange={reload} />)}</ul>
      )}
    </>
  );
}
