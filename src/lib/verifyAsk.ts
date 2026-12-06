import type { Place } from "#lib/types.js";
import { isRecentlyVerified } from "#lib/verification.js";

// The drawer's "still accepts bitcoin?" ask (#1620): on a place not verified
// in a year, never-verified ones included. Only once its details are in: a
// bulk-feed row has no verified_at either, so a load still running, or one
// that failed and left the map drawer on the bulk row, would ask about any
// place. Never on a deleted place.
export const shouldAskVerify = (
	place: Pick<Place, "verified_at" | "deleted_at">,
	details: { loading: boolean; failed: boolean },
): boolean => {
	if (details.loading || details.failed || place.deleted_at) return false;
	return !isRecentlyVerified(place.verified_at);
};

// verify_prompt_shown counts each place once per visit. The drawer content
// remounts on every mobile expand, boost view and area-drawer refetch, so
// counting per mount would inflate the funnel's denominator.
const shownPlaces = new Set<Place["id"]>();

// True the first time the ask shows for this place in this visit.
export const markVerifyAskShown = (id: Place["id"]): boolean => {
	if (shownPlaces.has(id)) return false;
	shownPlaces.add(id);
	return true;
};
