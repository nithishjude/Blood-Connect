import { handle } from '@/lib/server/api';
import { getContext } from '@/lib/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const handler = (request: Request) => handle(getContext(), request);
export { handler as GET, handler as POST, handler as PATCH };
