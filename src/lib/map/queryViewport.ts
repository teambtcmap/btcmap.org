// Legacy /map supported `?lat=X&long=Y` for the initial viewport, including
// a bounds form with two pairs (`?lat=A&long=B&lat=C&long=D`). Embeds rely
// on this contract, so the MapLibre rewrite has to honor it even though
// the in-page UI uses the hash format.

import type { SphericalBbox } from "#lib/map/bbox.js";

export type LatLongQuery =
	| { kind: "point"; lat: number; lng: number }
	| { kind: "bounds"; sw: [number, number]; ne: [number, number] };

const isFiniteCoord = (lat: number, lng: number): boolean =>
	Number.isFinite(lat) &&
	Number.isFinite(lng) &&
	lat >= -90 &&
	lat <= 90 &&
	lng >= -180 &&
	lng <= 180;

const parseNumber = (raw: string | undefined): number => {
	if (raw === undefined || raw.trim() === "") return Number.NaN;
	return Number(raw);
};

export const parseLatLongQuery = (
	searchParams: URLSearchParams,
): LatLongQuery | null => {
	const lats = searchParams.getAll("lat");
	const longs = searchParams.getAll("long");
	if (lats.length === 0 || longs.length === 0) return null;

	if (lats.length >= 2 && longs.length >= 2) {
		const lat1 = parseNumber(lats[0]);
		const lng1 = parseNumber(longs[0]);
		const lat2 = parseNumber(lats[1]);
		const lng2 = parseNumber(longs[1]);
		if (!isFiniteCoord(lat1, lng1) || !isFiniteCoord(lat2, lng2)) return null;
		return {
			kind: "bounds",
			sw: [Math.min(lng1, lng2), Math.min(lat1, lat2)],
			ne: [Math.max(lng1, lng2), Math.max(lat1, lat2)],
		};
	}

	const lat = parseNumber(lats[0]);
	const lng = parseNumber(longs[0]);
	if (!isFiniteCoord(lat, lng)) return null;
	return { kind: "point", lat, lng };
};

// The inverse for a [west, south, east, north] box. The parser reads the two
// pairs by min/max, so a box that wraps the antimeridian (west > east, as
// areaBbox reports the US, Russia or Fiji) would come back as its complement:
// keep the wider side of the line instead. Four decimals are ~11 m.
export const latLongBoundsQuery = ([
	west,
	south,
	east,
	north,
]: SphericalBbox): string => {
	let [w, e] = [west, east];
	if (west > east) {
		// The part from west to 180 against the part from -180 to east
		if (180 - west >= east + 180) e = 180;
		else w = -180;
	}
	const coord = (value: number) => String(Number(value.toFixed(4)));
	return `lat=${coord(south)}&long=${coord(w)}&lat=${coord(north)}&long=${coord(e)}`;
};
