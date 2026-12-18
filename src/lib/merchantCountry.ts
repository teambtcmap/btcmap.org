import type { MerchantCountry } from "#lib/types.js";

import type { PlaceArea } from "$types/btcmap-api/PlaceArea";

// The country a place sits in, from /v4/places/{id}/areas?type=country, for
// the place page's link to its country page (#1784). The alias is the
// country's ISO code and its page's path; the name is the OSM one, which the
// page swaps for the app language's.
//
// A place in a territory sits in two country areas, e.g. Puerto Rico and the
// United States; the smaller one is the more specific, so it wins, whatever
// order the API lists them in.
const areaSize = (area: PlaceArea): number => {
	const size = area.tags.area_km2;
	return typeof size === "number" && Number.isFinite(size) ? size : Infinity;
};

export const merchantCountry = (
	areas: PlaceArea[],
): MerchantCountry | undefined => {
	const area = areas
		.filter((candidate) => candidate.alias)
		.reduce<PlaceArea | undefined>(
			(smallest, candidate) =>
				smallest && areaSize(smallest) <= areaSize(candidate)
					? smallest
					: candidate,
			undefined,
		);
	if (!area) return undefined;
	const name = area.tags.name;
	return {
		alias: area.alias,
		name: typeof name === "string" && name ? name : area.alias.toUpperCase(),
	};
};
