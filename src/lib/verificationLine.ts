import type { DetailsState } from "#lib/placeDetailsState.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import type { Place } from "#lib/types.js";
import { formatVerifiedAge, formatVerifiedHuman } from "#lib/utils.js";
import { isRecentlyVerified } from "#lib/verification.js";
import { shouldAskVerify } from "#lib/verifyAsk.js";

export type VerificationLine = {
	// loading: the drawer still shows the bulk-feed row, which has no date
	state: "loading" | "fresh" | "stale" | "never";
	// "Verified {date}", in the app language; unset without a date
	date: string | undefined;
	// The amber icon beside a stale date
	staleIcon: "schedule" | "error_outline" | undefined;
	// The "Verify location" link after the date
	offerVerify: boolean;
	// "Still accepts bitcoin?" (#1620), see shouldAskVerify
	ask: boolean;
};

// What the "Verified … · Verify location" line says on the place page and in
// the drawers, in one place so the two can only differ on purpose. Where they
// do:
// - a stale date reads as a date on the page and as its age in the drawer
//   ("Verified 22 months ago"), which has less room for a reader to count
// - the stale icon is the page's clock and the drawer's error_outline
// - the drawer's ask takes the link's place right under the line; the page
//   asks under its comment box, so its link stays
export const verificationLine = (
	place: Pick<Place, "verified_at" | "deleted_at">,
	details: DetailsState,
	layout: PlaceLayout,
	locale: string | null | undefined,
): VerificationLine => {
	const verifiedAt = place.verified_at;
	const ask = shouldAskVerify(place, details);
	const offerVerify =
		!place.deleted_at && (layout === "page" || (!details.loading && !ask));

	if (!verifiedAt) {
		return {
			state: details.loading ? "loading" : "never",
			date: undefined,
			staleIcon: undefined,
			offerVerify,
			ask,
		};
	}
	if (isRecentlyVerified(verifiedAt)) {
		return {
			state: "fresh",
			date: formatVerifiedHuman(verifiedAt, locale, { inSentence: true }),
			staleIcon: undefined,
			offerVerify,
			ask,
		};
	}
	return {
		state: "stale",
		date:
			layout === "page"
				? formatVerifiedHuman(verifiedAt, locale, { inSentence: true })
				: formatVerifiedAge(verifiedAt, locale),
		staleIcon: layout === "page" ? "schedule" : "error_outline",
		offerVerify,
		ask,
	};
};
