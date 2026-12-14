import { getContext } from './db';
import { widenDueRequests } from './matching';

const store = globalThis as unknown as { widening?: NodeJS.Timeout };

export function startWidening() {
  if (store.widening) return;
  store.widening = setInterval(async () => {
    try {
      await widenDueRequests(getContext());
    } catch (error) {
      console.error('Could not widen requests:', error);
    }
  }, 15000);
  store.widening.unref();
}
