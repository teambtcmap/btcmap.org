import type { DetailsState } from "#lib/placeDetailsState.js";
import { detailsIn } from "#lib/placeDetailsState.js";
import type { Place } from "#lib/types.js";

// Whether a place's missing opening hours or phone show as an "Add" link to
// the OSM editor (#1793): once its details are in (see placeDetailsState.ts),
// never on a deleted place, and only with an edit link to send the visitor
// to. Narrows editUrl for the caller.
export const shouldAskMissingField = (
	place: Pick<Place, "deleted_at">,
	editUrl: string | undefined,
	details: DetailsState,
): editUrl is string => detailsIn(details) && !place.deleted_at && !!editUrl;
