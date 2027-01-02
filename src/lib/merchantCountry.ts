import { hasCountryPageTags } from "#lib/area/routeConfigs.js";
import type { MerchantCountry } from "#lib/types.js";

import type { PlaceArea } from "$types/btcmap-api/PlaceArea";

// The country a place sits in, from /v4/places/{id}/areas?type=country, for
// the place page's link to its country page (#1784). The alias is the
// country's ISO code and its page's path; the name is the OSM one, which the
// page swaps for the app language's.
//
// A place in a territory sits in two country areas, e.g. Puerto Rico and the
// United States; the smaller one is the more specific, so it wins, whatever
// order the API lists them in. A country whose page wouldn't open (it lacks
// a tag the page needs) isn't linked: the next smallest is.
const areaSize = (area: PlaceArea): number => {
	const size = area.tags.area_km2;
	return typeof size === "number" && Number.isFinite(size) ? size : Infinity;
};

const smallestCountry = (areas: PlaceArea[]): PlaceArea | undefined =>
	areas
		.filter((candidate) => candidate.alias)
		.reduce<PlaceArea | undefined>(
			(smallest, candidate) =>
				smallest && areaSize(smallest) <= areaSize(candidate)
					? smallest
					: candidate,
			undefined,
		);

export const merchantCountry = (
	areas: PlaceArea[],
): MerchantCountry | undefined => {
	const area = smallestCountry(
		areas.filter((candidate) => hasCountryPageTags(candidate.tags)),
	);
	if (!area) return undefined;
	// hasCountryPageTags made sure the name is a string
	return { alias: area.alias, name: String(area.tags.name) };
};

// The ISO code for the structured data's address: the same smallest country,
// but one without a page counts too, since nothing links to it.
export const merchantCountryCode = (
	areas: PlaceArea[],
): PlaceArea["alias"] | undefined => smallestCountry(areas)?.alias;
