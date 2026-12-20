import localforage from "localforage";
import type { Writable } from "svelte/store";

import { API_BASE } from "#lib/api-base.js";
import api from "#lib/axios.js";
import type { SyncErrorKey } from "#lib/store.js";
import { clearTables } from "#lib/sync/clearTables.js";

// Base interface for syncable entities
interface SyncableEntity {
	id: string | number;
	updated_at: string;
	deleted_at?: string | null;
}

// The i18n keys of each sync's error messages
const SYNC_ERRORS = {
	areas: {
		loadLocally: "errors.loadAreasLocally",
		sync: "errors.syncAreas",
		loadFromApi: "errors.loadAreasFromApi",
	},
	events: {
		loadLocally: "errors.loadEventsLocally",
		sync: "errors.syncEvents",
		loadFromApi: "errors.loadEventsFromApi",
	},
	users: {
		loadLocally: "errors.loadUsersLocally",
		sync: "errors.syncUsers",
		loadFromApi: "errors.loadUsersFromApi",
	},
} as const satisfies Record<
	string,
	Record<"loadLocally" | "sync" | "loadFromApi", SyncErrorKey>
>;

// Configuration for creating a sync function
export interface SyncConfig<T extends SyncableEntity> {
	name: keyof typeof SYNC_ERRORS;
	storageKey: string;
	apiEndpoint: string;
	limit: number;
	store: Writable<T[]>;
	errorStore: Writable<SyncErrorKey | "">;
	filterDeleted: (item: T) => boolean;
	legacyTables?: string[];
	// Server-side cache (optional, only areas uses this)
	serverCache?: {
		get: () => T[];
		set: (data: T[]) => void;
		getLastSync: () => Date | null;
	};
	cacheDuration?: number;
}

// A usable row is an object with a string/number id and a parseable
// updated_at — the two fields the merge maps and the pagination cursor
// actually rely on. Anything else is corruption: a non-JSON API response
// (maintenance page, proxy error) parsed as a string gets character-iterated
// by the crawl loops, and the dedup collapse leaves exactly one stray
// character (typically a trailing "\n") that then survives every incremental
// merge in the persisted cache forever — crashing every consumer that trusts
// the row shape. Validate at both trust boundaries: API responses and cache
// hydration (so already-poisoned caches self-heal).
export function isSyncableRow<T extends SyncableEntity>(
	item: unknown,
): item is T {
	if (typeof item !== "object" || item === null) return false;
	const { id, updated_at } = item as { id?: unknown; updated_at?: unknown };
	return (
		(typeof id === "string" || typeof id === "number") &&
		typeof updated_at === "string" &&
		!Number.isNaN(Date.parse(updated_at))
	);
}

// Validates one crawl page at the API trust boundary — shared by both crawl
// loops so their anomaly semantics cannot drift. Throws on a non-JSON
// response (a string would otherwise be character-iterated into the cache)
// and on a non-empty page with zero valid rows (which must surface as an
// error, not silently truncate the sync — it also can't advance the cursor,
// so continuing would spin in place). An empty page is the normal end of
// data. Pagination advances on the RAW count; the cursor and the merge use
// only the validated rows.
export function validateSyncPage<T extends SyncableEntity>(
	data: unknown,
): { rows: T[]; rawCount: number } {
	if (!Array.isArray(data)) {
		throw new Error("API returned invalid data format");
	}
	const rows = data.filter((item) => isSyncableRow<T>(item));
	if (data.length && !rows.length) {
		throw new Error("API page contained no valid rows");
	}
	return { rows, rawCount: data.length };
}

// Advances the pagination cursor past a page. The v2 updated_since is
// inclusive (the crawl dedup exists precisely because each page's last row
// reappears on the next), so a FULL page whose rows all share one timestamp
// can never advance the cursor — the crawl would refetch the same page
// forever (#1164; real data: a reports backfill wrote 10k rows in under 7s,
// so a bulk write with identical timestamps is one migration away). When the
// cursor is stuck, nudge one millisecond past it: rows sharing the timestamp
// beyond the page boundary are deferred until they next update — bounded
// staleness beats an unbreakable refetch loop. A within-timestamp
// continuation is impossible against this API (updated_since + limit is the
// whole pagination surface — no page token, no id tiebreak; a full re-crawl
// pages through the same API and hits the same tie), so the nudge is the
// only progress-guaranteeing option; the warn keeps the deferral from being
// silent. isSyncableRow guarantees pageLast parses.
export function nextCursor(
	previous: string,
	pageLast: string,
	label = "sync",
): string {
	if (pageLast !== previous) return pageLast;
	console.warn(
		`${label}: pagination cursor stuck at ${pageLast} (full page of identical timestamps); nudging +1ms — rows sharing this timestamp beyond the page boundary are deferred until they next update`,
	);
	return new Date(Date.parse(pageLast) + 1).toISOString();
}

// Factory function that creates a sync function with its own state
export function createSyncFunction<T extends SyncableEntity>(
	config: SyncConfig<T>,
): () => Promise<void> {
	// Each sync function maintains its own concurrency flag
	let syncInProgress = false;

	return async () => {
		if (syncInProgress) {
			console.info(
				`${config.name} sync already in progress, skipping concurrent invocation`,
			);
			return;
		}

		syncInProgress = true;

		try {
			const isServerSide = typeof window === "undefined";

			// Server-side cache handling (only for areas)
			if (isServerSide && config.serverCache && config.cacheDuration) {
				const cachedData = config.serverCache.get();
				const lastSync = config.serverCache.getLastSync();

				if (cachedData.length && lastSync) {
					// Use cache if still fresh
					if (Date.now() - lastSync.getTime() < config.cacheDuration) {
						config.store.set(cachedData);
						return;
					}

					// Do incremental update from expired cache
					const updatedData = await incrementalSync(
						cachedData,
						config.apiEndpoint,
						config.limit,
						config.filterDeleted,
					);
					config.store.set(updatedData);
					config.serverCache.set(updatedData);
					return;
				}
			}

			// Client-side: clear legacy storage tables
			if (!isServerSide && config.legacyTables?.length) {
				clearTables(config.legacyTables);
			}

			// Try to get cached data from local storage (client-side only)
			let cachedData: T[] | null = null;
			if (!isServerSide) {
				try {
					cachedData = await localforage.getItem(config.storageKey);
					// Persisted data is untrusted input: drop corrupt rows (or the
					// whole value if it isn't an array) so a poisoned cache heals
					// on the next sync instead of crashing consumers forever.
					cachedData = Array.isArray(cachedData)
						? cachedData.filter((item) => isSyncableRow<T>(item))
						: null;
				} catch (err) {
					console.error(`Could not load ${config.name} locally:`, err);
					config.errorStore.set(SYNC_ERRORS[config.name].loadLocally);
				}
			}

			let resultData: T[];

			if (!cachedData) {
				// Initial sync - fetch all data from API
				resultData = await initialSync(
					config.apiEndpoint,
					config.limit,
					config.filterDeleted,
					config.errorStore,
					SYNC_ERRORS[config.name].loadFromApi,
				);
			} else {
				// Incremental sync - update from cached data
				try {
					resultData = await incrementalSync(
						cachedData,
						config.apiEndpoint,
						config.limit,
						config.filterDeleted,
					);
				} catch (err) {
					// On error, fall back to cached data
					console.error(`Could not update ${config.name} from API:`, err);
					config.store.set(cachedData);
					return;
				}
			}

			// Save to stores
			if (resultData.length) {
				config.store.set(resultData);

				// Save to local storage (client-side)
				if (!isServerSide) {
					try {
						await localforage.setItem(config.storageKey, resultData);
					} catch (err) {
						console.error(`Could not store ${config.name} locally:`, err);
					}
				}

				// Save to server cache if configured
				if (isServerSide && config.serverCache) {
					config.serverCache.set(resultData);
				}
			}
		} catch (err) {
			console.error(`${config.name} sync failed:`, err);
			config.errorStore.set(SYNC_ERRORS[config.name].sync);
		} finally {
			syncInProgress = false;
		}
	};
}

// Initial sync - fetch all data from the beginning
async function initialSync<T extends SyncableEntity>(
	apiEndpoint: string,
	limit: number,
	filterDeleted: (item: T) => boolean,
	errorStore: SyncConfig<T>["errorStore"],
	errorKey: SyncErrorKey,
): Promise<T[]> {
	let updatedSince = "2022-01-01T00:00:00.000Z";
	let responseCount: number;
	// Map dedup: keys keep insertion order and set() updates in place, so this
	// matches the previous push-or-replace semantics at O(1) per row instead
	// of a findIndex scan (quadratic over 100k+ event rows on the dupe path).
	const dataMap = new Map<string | number, T>();

	do {
		try {
			const response = await api.get<T[]>(
				`${API_BASE}/v2/${apiEndpoint}?updated_since=${updatedSince}&limit=${limit}`,
			);

			const { rows: newItems, rawCount } = validateSyncPage<T>(response.data);
			responseCount = rawCount;
			if (!responseCount) break;

			updatedSince = nextCursor(
				updatedSince,
				newItems[newItems.length - 1].updated_at,
				apiEndpoint,
			);

			for (const item of newItems) {
				dataMap.set(item.id, item);
			}
		} catch (error) {
			errorStore.set(errorKey);
			console.error(error);
			break;
		}
	} while (responseCount === limit);

	// Filter out deleted items
	return Array.from(dataMap.values()).filter(filterDeleted);
}

// Incremental sync - update from existing cached data
async function incrementalSync<T extends SyncableEntity>(
	cachedData: T[],
	apiEndpoint: string,
	limit: number,
	filterDeleted: (item: T) => boolean,
): Promise<T[]> {
	// Sort cache to find most recent updated_at
	const cacheSorted = [...cachedData];
	cacheSorted.sort(
		(a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at),
	);

	let updatedSince = cacheSorted[0]?.updated_at || "2022-01-01T00:00:00.000Z";
	let responseCount: number;

	// Use Map for O(1) lookups instead of array operations
	const dataMap = new Map(cachedData.map((item) => [item.id, item]));

	do {
		const response = await api.get<T[]>(
			`${API_BASE}/v2/${apiEndpoint}?updated_since=${updatedSince}&limit=${limit}`,
		);

		// A throw from validateSyncPage propagates to the caller, which falls
		// back to the (already sanitized) cached data.
		const { rows: newItems, rawCount } = validateSyncPage<T>(response.data);
		responseCount = rawCount;
		if (!responseCount) break;

		updatedSince = nextCursor(
			updatedSince,
			newItems[newItems.length - 1].updated_at,
			apiEndpoint,
		);

		// Update or add items
		for (const item of newItems) {
			if (filterDeleted(item)) {
				dataMap.set(item.id, item);
			} else {
				// Item was deleted, remove from cache
				dataMap.delete(item.id);
			}
		}
	} while (responseCount === limit);

	return Array.from(dataMap.values());
}
