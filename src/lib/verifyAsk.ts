import type { VerifyPromptSource } from "#lib/analytics.js";
import type { DetailsState } from "#lib/placeDetailsState.js";
import { detailsIn } from "#lib/placeDetailsState.js";
import type { Place } from "#lib/types.js";
import { isRecentlyVerified } from "#lib/verification.js";

// The drawer's "still accepts bitcoin?" ask (#1620): on a place not verified
// in a year, never-verified ones included. Only once its details are in: a
// bulk-feed row has no verified_at either, so a load still running, or one
// that failed and left the map drawer on the bulk row, would ask about any
// place. Never on a deleted place.
export const shouldAskVerify = (
	place: Pick<Place, "verified_at" | "deleted_at">,
	details: DetailsState,
): boolean => {
	if (!detailsIn(details) || place.deleted_at) return false;
	return !isRecentlyVerified(place.verified_at);
};

// verify_prompt_shown counts each place once per visit and surface. The
// drawer content remounts on every mobile expand, boost view and area-drawer
// refetch, so counting per mount would inflate the funnel's denominator; the
// page asking after the drawer did is a showing of its own funnel.
const shownPlaces = new Set<`${VerifyPromptSource}:${Place["id"]}`>();

// True the first time the ask shows for this place on this surface in this
// visit.
export const markVerifyAskShown = (
	id: Place["id"],
	source: VerifyPromptSource,
): boolean => {
	const key = `${source}:${id}` as const;
	if (shownPlaces.has(key)) return false;
	shownPlaces.add(key);
	return true;
};
