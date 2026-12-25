// Optional content (skins, accessories, breeds, rooms). Pet logic never imports this file:
// the app asks it what to DRAW. Items are cosmetic by construction; there is no field for stats.
import type { KeyValueStorage } from './types.ts';

export type Slot = 'skin' | 'accessory' | 'breed' | 'room';

export interface CatalogItem {
  id: string;
  slot: Slot;
  /** Entitlement needed to use it. Absent means free. */
  requires?: string;
  /** Feature flag that must be on. Lets you ship content dark, or pull it. */
  flag?: string;
}

export type Loadout = Record<Slot, string>;

/** Implement with Steam, a store receipt, your own server, or a licence key. */
export interface EntitlementProvider {
  fetchOwned(): Promise<string[]>;
}
export interface FeatureFlags {
  isEnabled(flag: string): boolean;
}

export const nothingForSale: EntitlementProvider = { fetchOwned: async () => [] };
export const staticFlags = (on: string[] = []): FeatureFlags => ({ isEnabled: (flag) => on.includes(flag) });

const CACHE_KEY = 'entitlements.cache';

/**
 * Ask the provider; if it is unreachable, keep what was last confirmed so offline users keep their purchases.
 * The cache is editable by the user: verify anything valuable with a signed receipt or a server.
 */
export async function loadOwned(provider: EntitlementProvider, cache: KeyValueStorage): Promise<Set<string>> {
  try {
    const owned = await provider.fetchOwned(); // an empty answer is real (refunds), so it is cached too
    await cache.write(CACHE_KEY, JSON.stringify(owned)).catch(() => {});
    return new Set(owned);
  } catch {
    try {
      const saved: unknown = JSON.parse((await cache.read(CACHE_KEY)) ?? '[]');
      return new Set(Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : []);
    } catch {
      return new Set();
    }
  }
}

export const canUse = (item: CatalogItem, owned: ReadonlySet<string>, flags: FeatureFlags): boolean =>
  (!item.requires || owned.has(item.requires)) && (!item.flag || flags.isEnabled(item.flag));

/**
 * What to actually show. An unavailable choice falls back to the default but is NOT erased,
 * so it returns by itself once ownership is confirmed again.
 */
export function resolveLoadout(
  chosen: Partial<Loadout>, defaults: Loadout, catalog: CatalogItem[],
  owned: ReadonlySet<string>, flags: FeatureFlags,
): Loadout {
  const result = { ...defaults };
  for (const slot of Object.keys(defaults) as Slot[]) {
    const item = catalog.find((i) => i.id === chosen[slot] && i.slot === slot);
    if (item && canUse(item, owned, flags)) result[slot] = item.id;
  }
  return result;
}
