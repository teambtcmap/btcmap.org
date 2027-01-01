import type { Writable } from "svelte/store";
import { derived, readable, writable } from "svelte/store";

import type en from "#lib/i18n/locales/en.json";
import type { Area, Boost, Event, OSMTags, Place, User } from "#lib/types.js";

import type { PlaceIssue as ApiPlaceIssue } from "$types/btcmap-api/PlaceIssue";

export const socials = readable({
	x: "https://x.com/btcmap",
	nostr:
		"https://nosta.me/nprofile1qqsra2ey033mkdwl5w8q0jss9ak69zafh82xsuvhwsaauw3trkq2amgax6f75",
	matrix: "https://matrix.to/#/#btcmap:matrix.org",
	github: "https://github.com/teambtcmap",
	amboss:
		"https://amboss.space/node/038f4d8a3fdeeb92bbcd97f510c28c2ad814f1736792f5df97a476d38ef4280cb5",
});

export const places: Writable<Place[]> = writable([]);
export const placesById = derived(
	places,
	($places) => new Map($places.map((p) => [p.id, p])),
);
// A sync error is the i18n key of its message, not text: a sync can run
// before the first locale has loaded, so the page that toasts it translates
// it (syncErrorToast). A key that is not in en.json does not compile.
type ErrorKey<K extends keyof (typeof en)["errors"]> = `errors.${K}`;
export type SyncErrorKey = ErrorKey<
	| "loadError"
	| "updateError"
	| "recentUpdates"
	| "storePlaces"
	| "loadPlacesLocally"
	| "loadAreasLocally"
	| "loadEventsLocally"
	| "loadUsersLocally"
	| "syncAreas"
	| "syncEvents"
	| "syncUsers"
	| "loadAreasFromApi"
	| "loadEventsFromApi"
	| "loadUsersFromApi"
>;
// What a sync error store holds: "" while there is no error
export type SyncError = SyncErrorKey | "";
export const placesError = writable<SyncError>("");

// Progress tracking for places sync. The status is an i18n key with its
// values, not text: the root layout starts the sync before the first locale
// has loaded, so the templates translate it, not the sync.
export type PlacesLoadingStatus = {
	key: `status.${string}`;
	values?: Record<string, number>;
};
export const placesLoadingStatus = writable<PlacesLoadingStatus | null>(null);
export const placesLoadingProgress = writable<number>(0); // 0-100 percentage

// True once the lazy verified_at enrichment has loaded. The dates are only
// fetched when the recency filter is engaged, so the map markers + nearby list
// gate on this to stay inert until the dates are present. See
// src/lib/sync/places.ts (ensureVerifiedDates).
export const verifiedDatesLoaded = writable(false);

// True once the lazy payment-tag enrichment has loaded. The ?onchain&lightning&nfc
// embed filter (#1269) needs osm:payment:* fields, which neither the bulk CDN
// feed nor (pre-#1269) MAP_SYNC rows carry — same lazy pattern as
// verifiedDatesLoaded above. See src/lib/sync/places.ts (ensurePaymentMethods).
export const paymentTagsLoaded = writable(false);

export const users: Writable<User[]> = writable([]);
export const userError = writable<SyncError>("");

export const events: Writable<Event[]> = writable([]);
export const eventError = writable<SyncError>("");

export const areas: Writable<Area[]> = writable([]);
export const areaError = writable<SyncError>("");

export const syncStatus: Writable<boolean> = writable();

export const boost: Writable<Boost> = writable();
export const resetBoost = writable(0);
export const boostHash: Writable<string> = writable();

export const showTags: Writable<OSMTags | undefined> = writable();
export const taggingIssues: Writable<ApiPlaceIssue[] | undefined> = writable();
