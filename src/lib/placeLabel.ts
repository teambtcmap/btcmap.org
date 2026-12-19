import { getPlaceDetails } from "#lib/placeDetails.js";
import { nameInLanguage } from "#lib/placeName.js";
import type { Place } from "#lib/types.js";

// Place names for lists of the user's own things (My photos, My comments).
// $places rows come from the bulk feed, which carries no names, so a row is
// named only when the place was refreshed this session; the rest come from
// getPlaceDetails, one shared, cached request per place.

// The caller's $_, so this module stays free of the i18n store
type Translate = (key: string, options: { values: { id: number } }) => string;

// The name in the display language (getDisplayLang), else the plain name,
// else a readable "Place #<id>" for a place that's gone, unnamed or still
// loading
export const placeLabel = (
	place: Place | undefined,
	id: Place["id"],
	lang: string,
	t: Translate,
): string =>
	nameInLanguage(place?.name, place?.localized_name, lang) ||
	t("merchant.fallbackName", { values: { id } });

// A few at a time, so a long list doesn't fire every lookup at once
const LOOKUPS_AT_ONCE = 4;

// Hands each place it could load to onLoaded as it lands. A failed lookup
// is left out: that place keeps its "Place #<id>" label.
export const loadPlaceNames = async (
	ids: Iterable<Place["id"]>,
	known: ReadonlyMap<Place["id"], Place>,
	onLoaded: (place: Place) => void,
): Promise<void> => {
	const queue = [...new Set(ids)].filter((id) => !known.get(id)?.name);
	const worker = async () => {
		for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
			try {
				onLoaded(await getPlaceDetails(id));
			} catch (error) {
				console.error(`place name: lookup failed for ${id}`, error);
			}
		}
	};
	await Promise.all(Array.from({ length: LOOKUPS_AT_ONCE }, worker));
};
