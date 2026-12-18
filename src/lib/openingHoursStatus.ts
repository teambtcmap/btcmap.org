import OpeningHours from "opening_hours";

export type OpenStatus = {
	isOpen: boolean;
	nextChange: Date | null;
};

export type Coords = { lat: number; lon: number };

// Public and school holidays need a country, which the library isn't given:
// with coordinates it would write a console.error and throw
const HOLIDAY_RULE = /\b(PH|SH)\b/;

// The library's reading of a value, for the open-status pill and the week
// (openingHoursWeek.ts), or null when it can't read it. Coordinates give
// sunrise/sunset rules the place's sun times. The library reads lat/lon as
// strings, as Nominatim sends them, and ignores numbers. Empty
// country_code/state means no public-holiday awareness: the library needs a
// full nominatim response for that, which we don't have.
export const readOpeningHours = (
	value: string | undefined,
	coords?: Coords,
): OpeningHours | null => {
	if (!value?.trim()) return null;
	if (coords && HOLIDAY_RULE.test(value)) return null;
	try {
		return new OpeningHours(
			value,
			coords
				? {
						lat: String(coords.lat),
						lon: String(coords.lon),
						address: { country_code: "", state: "" },
					}
				: null,
		);
	} catch {
		return null;
	}
};

export function getOpenStatus(
	hoursString: string | undefined,
	coords?: Coords,
): OpenStatus | null {
	const oh = readOpeningHours(hoursString, coords);
	if (!oh) return null;
	try {
		return { isOpen: oh.getState(), nextChange: oh.getNextChange() ?? null };
	} catch {
		return null;
	}
}
