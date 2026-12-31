import type { Place } from "#lib/types.js";
import { calculateDistance } from "#lib/utils.js";

import type { SearchedPlace } from "$types/btcmap-api/SearchedPlace";

// The places nearest to a place, for the place page's way on to another one
// (#1782). Rows come from /v4/places/search, which answers with a square
// around the place, unsorted and without removed places.

export const NEARBY_RADIUS_KM = 5;

const NEARBY_LIMIT = 5;

// What the search is asked for; it answers with its own fixed set today, so
// these only trim the answer once it honours `fields`
export const NEARBY_FIELDS = [
	"id",
	"name",
	"localized_name",
	"lat",
	"lon",
	"icon",
	"address",
	"opening_hours",
	"photo_id",
] as const satisfies (keyof SearchedPlace)[];

export type NearbyListing = {
	id: SearchedPlace["id"];
	name: SearchedPlace["name"];
	localizedName?: SearchedPlace["localized_name"];
	icon: SearchedPlace["icon"];
	address?: SearchedPlace["address"];
	openingHours?: SearchedPlace["opening_hours"];
	photoId?: SearchedPlace["photo_id"];
	lat: SearchedPlace["lat"];
	lon: SearchedPlace["lon"];
	distanceKm: number;
};

export const nearbyPlaces = (
	origin: Pick<Place, "id" | "lat" | "lon">,
	rows: SearchedPlace[],
): NearbyListing[] =>
	rows
		.filter(
			(row) =>
				row.id !== origin.id &&
				row.name?.trim() &&
				Number.isFinite(row.lat) &&
				Number.isFinite(row.lon),
		)
		.map((row) => ({
			id: row.id,
			name: row.name,
			localizedName: row.localized_name,
			icon: row.icon,
			address: row.address,
			openingHours: row.opening_hours,
			photoId: row.photo_id,
			lat: row.lat,
			lon: row.lon,
			distanceKm: calculateDistance(origin.lat, origin.lon, row.lat, row.lon),
		}))
		.filter((place) => place.distanceKm <= NEARBY_RADIUS_KM)
		.sort((a, b) => a.distanceKm - b.distanceKm || a.id - b.id)
		.slice(0, NEARBY_LIMIT);
