import OpeningHours from "opening_hours";

// The opening hours of today and the six days after it, read with the same
// library as the open-status pill (#1783), so a visitor sees today first and
// then the days ahead, with day names and times in the app language.
//
// Days run on the visitor's clock, as the pill's state does: the place's own
// time zone isn't known here.

type Coords = { lat: number; lon: number };

type OpenRange = { from: Date; to: Date };

export type DayHours = {
	// Local midnight
	date: Date;
	// Open the whole day, e.g. 24/7
	allDay: boolean;
	// The ranges that start this day; a late one ends on the next
	ranges: OpenRange[];
};

type DayLabels = { closed: string; allDay: string };

const DAYS_SHOWN = 7;

// Public and school holidays need a country, which the library isn't given:
// it would write a console.error and throw, so these skip it
const HOLIDAY_RULE = /\b(PH|SH)\b/;

const startOfDay = (date: Date, offset = 0) =>
	new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);

// Null when the value doesn't parse, or when it says more than a list of
// times can: a comment ("by appointment"), unknown hours, or public holidays,
// which need a country the library isn't given. The caller then shows the
// raw value.
export const upcomingOpeningHours = (
	value: string,
	now: Date,
	coords: Coords,
): DayHours[] | null => {
	if (!value.trim() || HOLIDAY_RULE.test(value)) return null;

	let intervals: [Date, Date, boolean, string | undefined][];
	const days = Array.from({ length: DAYS_SHOWN }, (_, i) => startOfDay(now, i));
	try {
		// Same nominatim stand-in as getOpenStatus: lat/lon as strings, as the
		// library reads them, and no country, so no public holidays
		const oh = new OpeningHours(value, {
			lat: String(coords.lat),
			lon: String(coords.lon),
			address: { country_code: "", state: "" },
		});
		// From yesterday, so a late range that runs into today is known to be
		// yesterday's; to the day after the last, so the last day's late range
		// keeps its real end
		intervals = oh.getOpenIntervals(
			startOfDay(now, -1),
			startOfDay(now, DAYS_SHOWN + 1),
		);
	} catch {
		return null;
	}
	if (intervals.some(([, , unknown, comment]) => unknown || comment)) {
		return null;
	}

	return days.map((date) => {
		const end = startOfDay(date, 1);
		const allDay = intervals.some(([from, to]) => from <= date && to >= end);
		const ranges = allDay
			? []
			: intervals
					.filter(([from]) => from >= date && from < end)
					.map(([from, to]) => ({ from, to }));
		return { date, allDay, ranges };
	});
};

// One entry per range, for the week's list, which puts each on its own line
// so a narrow card doesn't break a range in two
export const formatDayRanges = (
	day: DayHours,
	locale: string,
	labels: DayLabels,
): string[] => {
	if (day.allDay) return [labels.allDay];
	if (!day.ranges.length) return [labels.closed];
	const time = new Intl.DateTimeFormat(locale, {
		hour: "numeric",
		minute: "2-digit",
	});
	// Each end on its own: formatRange writes the dates in full once a range
	// runs past midnight
	return day.ranges.map(
		({ from, to }) => `${time.format(from)} – ${time.format(to)}`,
	);
};

export const formatDayHours = (
	day: DayHours,
	locale: string,
	labels: DayLabels,
): string => formatDayRanges(day, locale, labels).join(", ");

export const weekdayName = (date: Date, locale: string): string =>
	new Intl.DateTimeFormat(locale, { weekday: "long" }).format(date);

// The raw value one rule per line, for values the week can't show
export const openingHoursParts = (value: string): string[] =>
	value
		.split(";")
		.map((part) => part.trim())
		.filter(Boolean);
