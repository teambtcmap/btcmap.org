import { SvelteSet } from "svelte/reactivity";

import type { Place } from "#lib/types.js";

// Places whose primary photo answered 404 this session. Most places have no
// photo and the 404 carries no cache header, so a list row that mounts again
// skips the request instead of repeating it. Reactive, so a row reading it
// hides its photo as soon as the miss is confirmed.
const misses = new SvelteSet<Place["id"]>();

export const primaryPhotoMissing = (placeId: Place["id"]): boolean =>
	misses.has(placeId);

// An <img> error can't tell a 404 from a 5xx, a 429 or a dropped connection,
// so the row asks the API once more. A GET, not a HEAD: api.btcmap.org
// answers HEAD with 404 on every route, even where GET is 200. Only the
// status is read and the body dropped. Only a 404 is kept for the session;
// anything else leaves the place to be tried again on the row's next mount.
export const confirmPrimaryPhotoMissing = async (
	placeId: Place["id"],
	url: string,
	fetchFn: typeof fetch = fetch,
): Promise<void> => {
	try {
		const response = await fetchFn(url);
		response.body?.cancel().catch(() => {});
		if (response.status === 404) misses.add(placeId);
	} catch {
		// Unreachable: not a confirmed miss
	}
};
