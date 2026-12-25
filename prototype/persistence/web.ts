// Browser side: localStorage. Fine for a prototype; it can be cleared along with site data.
import type { KeyValueStorage } from './types.ts';

type WebStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/** Pass window.localStorage. Errors such as a full quota reject the promise. */
export const webStorage = (storage: WebStorage, prefix = 'kdmvpets:'): KeyValueStorage => ({
  read: async (key) => storage.getItem(prefix + key),
  write: async (key, value) => storage.setItem(prefix + key, value),
});
