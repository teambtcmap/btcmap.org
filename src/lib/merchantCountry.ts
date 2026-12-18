import type { MerchantCountry } from "#lib/types.js";

import type { PlaceArea } from "$types/btcmap-api/PlaceArea";

// The country a place sits in, from /v4/places/{id}/areas?type=country, for
// the place page's link to its country page (#1784). The alias is the
// country's ISO code and its page's path; the name is the OSM one, which the
// page swaps for the app language's.
export const merchantCountry = (
	areas: PlaceArea[],
): MerchantCountry | undefined => {
	const area = areas[0];
	if (!area?.alias) return undefined;
	const name = area.tags.name;
	return {
		alias: area.alias,
		name: typeof name === "string" && name ? name : area.alias.toUpperCase(),
	};
};
