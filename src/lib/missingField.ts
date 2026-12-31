import type { MissingField } from "#lib/analytics.js";
import type { DetailsState } from "#lib/placeDetailsState.js";
import { detailsIn } from "#lib/placeDetailsState.js";
import { getContactFields } from "#lib/transforms/place.js";
import type { Place } from "#lib/types.js";

// The fields a place is asked to fill in, each with the editor link its
// "Add …" goes to
export type MissingFieldAsks = Partial<Record<MissingField, string>>;

// Which of a place's opening hours and phone read "Add …" (#1793): the ones
// it lacks, once its details are in (see placeDetailsState.ts), never on a
// deleted place, and only with the API's own editor link. The fallbacks a
// caller might reach for are no editor: osm_url is the OSM viewer, and a node
// URL built from BTC Map's id is no OSM node.
export const missingFieldAsks = (
	place: Place,
	details: DetailsState,
): MissingFieldAsks => {
	const editUrl = place.osm_edit_url;
	if (!detailsIn(details) || place.deleted_at || !editUrl) return {};
	const asks: MissingFieldAsks = {};
	if (!place.opening_hours) asks.hours = editUrl;
	if (!getContactFields(place).phone) asks.phone = editUrl;
	return asks;
};
