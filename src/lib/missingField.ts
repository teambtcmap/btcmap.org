import type { Place } from "#lib/types.js";

// Whether a place's missing opening hours or phone show as an "Add" link to
// the OSM editor (#1793). Only once its details are in: a bulk-feed row has
// neither, so a load still running, or one that failed and left the map
// drawer on the bulk row, would ask about any place. Never on a deleted
// place, and only with an edit link to send the visitor to.
export const shouldAskMissingField = (
	place: Pick<Place, "deleted_at">,
	editUrl: string,
	details: { loading: boolean; failed: boolean },
): boolean =>
	!details.loading && !details.failed && !place.deleted_at && editUrl !== "";
