import type { Place } from "#lib/types.js";

// The caller's $_, so this module stays free of the i18n store
type Translate = (key: string, options: { values: { id: number } }) => string;

// A place's name for lists of the user's own things (My photos, My
// comments): from the app-wide places sync, and a readable "Place #<id>"
// for a place that's gone, unnamed or not synced yet
export const placeLabel = (
	places: Map<Place["id"], Place>,
	id: Place["id"],
	t: Translate,
): string =>
	places.get(id)?.name || t("merchant.fallbackName", { values: { id } });
