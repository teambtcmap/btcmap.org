import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
	formatDayHours,
	formatDayRanges,
	msUntilNextDay,
	openingHoursParts,
	upcomingOpeningHours,
	weekdayName,
} from "#lib/openingHoursWeek.js";

const LABELS = { closed: "Closed", allDay: "All day" };

const DRESDEN = { lat: 51.05, lon: 13.74 };

// Wednesday 16 December 2026, noon, on the visitor's clock; built inside each
// test, after the time zone is set
const wednesdayNoon = () => new Date(2026, 11, 16, 12, 0);

const time = (date: Date) =>
	`${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;

const summary = (value: string, now = wednesdayNoon()) =>
	upcomingOpeningHours(value, now, DRESDEN)?.map((day) => ({
		date: day.date.getDate(),
		allDay: day.allDay,
		ranges: day.ranges.map(({ from, to }) => `${time(from)}-${time(to)}`),
	}));

describe("upcomingOpeningHours", () => {
	beforeEach(() => {
		vi.stubEnv("TZ", "Europe/Berlin");
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("lists today and the six days after it, each from midnight", () => {
		const days = upcomingOpeningHours(
			"We-Fr 09:30-16:00; Sa,Su 09:00-16:00",
			wednesdayNoon(),
			DRESDEN,
		);
		expect(days?.map((day) => day.date)).toEqual(
			[16, 17, 18, 19, 20, 21, 22].map((date) => new Date(2026, 11, date)),
		);
	});

	it("gives each day its ranges, the hours already past included", () => {
		expect(summary("We-Fr 09:30-16:00; Sa,Su 09:00-16:00")).toEqual([
			{ date: 16, allDay: false, ranges: ["16 09:30-16 16:00"] },
			{ date: 17, allDay: false, ranges: ["17 09:30-17 16:00"] },
			{ date: 18, allDay: false, ranges: ["18 09:30-18 16:00"] },
			{ date: 19, allDay: false, ranges: ["19 09:00-19 16:00"] },
			{ date: 20, allDay: false, ranges: ["20 09:00-20 16:00"] },
			{ date: 21, allDay: false, ranges: [] },
			{ date: 22, allDay: false, ranges: [] },
		]);
	});

	it("keeps a lunch break as two ranges", () => {
		expect(summary("Mo-Fr 09:00-12:00,13:00-18:00")?.[0].ranges).toEqual([
			"16 09:00-16 12:00",
			"16 13:00-16 18:00",
		]);
	});

	it("shows a range past midnight on the day it starts, not on the next", () => {
		// Fr 22:00 runs into Saturday; Saturday itself has no hours of its own
		expect(summary("Mo-Fr 22:00-02:00")?.slice(0, 4)).toEqual([
			{ date: 16, allDay: false, ranges: ["16 22:00-17 02:00"] },
			{ date: 17, allDay: false, ranges: ["17 22:00-18 02:00"] },
			{ date: 18, allDay: false, ranges: ["18 22:00-19 02:00"] },
			{ date: 19, allDay: false, ranges: [] },
		]);
	});

	it("leaves out yesterday's late range that runs into today", () => {
		// Tuesday 22:00-02:00 reaches Wednesday morning: Tuesday's, not Wednesday's
		expect(summary("Tu 22:00-02:00")?.[0]).toEqual({
			date: 16,
			allDay: false,
			ranges: [],
		});
	});

	it("calls a day open around the clock all day", () => {
		expect(
			summary("24/7")?.every((day) => day.allDay && !day.ranges.length),
		).toBe(true);
	});

	it("doesn't call a day all day when it closes at midnight", () => {
		expect(summary("Mo-Su 10:00-24:00")?.[0]).toEqual({
			date: 16,
			allDay: false,
			ranges: ["16 10:00-17 00:00"],
		});
	});

	it("keeps the hours of a day that a run of full days ends in", () => {
		// The library joins Mo-Fr and Saturday's 00:00 start into one interval
		// that ends Saturday 14:00: Saturday still opens, it just doesn't start
		expect(summary("Mo-Fr 00:00-24:00; Sa 00:00-14:00")).toEqual([
			{ date: 16, allDay: true, ranges: [] },
			{ date: 17, allDay: true, ranges: [] },
			{ date: 18, allDay: true, ranges: [] },
			{ date: 19, allDay: false, ranges: ["19 00:00-19 14:00"] },
			{ date: 20, allDay: false, ranges: [] },
			{ date: 21, allDay: true, ranges: [] },
			{ date: 22, allDay: true, ranges: [] },
		]);
	});

	it("ends a range at midnight when a full day follows it", () => {
		// One interval from Wednesday 18:00 to Friday 02:00
		expect(
			summary("We 18:00-24:00; Th 00:00-24:00; Fr 00:00-02:00")?.slice(0, 3),
		).toEqual([
			{ date: 16, allDay: false, ranges: ["16 18:00-17 00:00"] },
			{ date: 17, allDay: true, ranges: [] },
			{ date: 18, allDay: false, ranges: ["18 00:00-18 02:00"] },
		]);
	});

	it("crosses a change of clocks without losing a day", () => {
		// Berlin goes to summer time on Sunday 29 March 2026
		const days = upcomingOpeningHours(
			"Mo-Su 09:00-17:00",
			new Date(2026, 2, 27, 12, 0),
			DRESDEN,
		);
		expect(days?.map((day) => day.date.getDate())).toEqual([
			27, 28, 29, 30, 31, 1, 2,
		]);
		expect(days?.[2].ranges.map(({ from }) => from.getHours())).toEqual([9]);
	});

	it("has no week for a value it can't read", () => {
		expect(
			upcomingOpeningHours("garbage text", wednesdayNoon(), DRESDEN),
		).toBeNull();
		expect(upcomingOpeningHours("", wednesdayNoon(), DRESDEN)).toBeNull();
	});

	it("has no week when the value leaves hours open to a comment or unknown", () => {
		// The raw value says more than a list of times could
		expect(
			upcomingOpeningHours(
				'Mo-Fr 09:00-17:00 "by appointment"',
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
		expect(
			upcomingOpeningHours("by appointment", wednesdayNoon(), DRESDEN),
		).toBeNull();
		// A comment on a closed rule, or on months outside the week, still says
		// something the week's "Closed" would hide
		expect(
			upcomingOpeningHours(
				'Mo-Th 10:00-16:00; Fr-Sa off "by appointment"',
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
		expect(
			upcomingOpeningHours('May-Oct "Check Website"', wednesdayNoon(), DRESDEN),
		).toBeNull();
		expect(
			upcomingOpeningHours(
				"Mo-Fr 09:00-17:00; Sa unknown",
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
	});

	it("has no week when the value needs public holidays, which it can't look up", () => {
		expect(
			upcomingOpeningHours(
				"Mo-Fr 09:00-17:00; PH off",
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
	});

	it("leaves holiday values to the raw display without the library logging an error", () => {
		// The library writes a console.error before it throws on PH or SH
		// without a country; an area page can hold dozens of such cards
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		expect(
			upcomingOpeningHours(
				"Mo-Fr 09:00-17:00; SH Mo-Fr 10:00-14:00",
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
		expect(
			upcomingOpeningHours(
				"Mo-Fr 09:00-17:00; PH off",
				wednesdayNoon(),
				DRESDEN,
			),
		).toBeNull();
		expect(error).not.toHaveBeenCalled();
		error.mockRestore();
	});

	it("uses the place's coordinates for sunrise and sunset", () => {
		// Reykjavik in mid-December: the sun rises after 11:00 local time, far
		// from the library's 06:00 guess without coordinates
		vi.stubEnv("TZ", "UTC");
		const days = upcomingOpeningHours(
			"sunrise-sunset",
			new Date("2026-12-16T12:00:00Z"),
			{ lat: 64.15, lon: -21.94 },
		);
		expect(days?.[0].ranges[0].from.getUTCHours()).toBeGreaterThanOrEqual(11);
	});
});

const day = (ranges: [Date, Date][], allDay = false) => ({
	date: new Date(2026, 11, 16),
	allDay,
	ranges: ranges.map(([from, to]) => ({ from, to })),
});
const at = (date: number, hours: number, minutes = 0) =>
	new Date(2026, 11, date, hours, minutes);

describe("formatDayHours", () => {
	it("writes the times as the language does", () => {
		const opening = day([[at(16, 9, 30), at(16, 16)]]);
		expect(formatDayHours(opening, "en-US", LABELS)).toBe("9:30 AM – 4:00 PM");
		expect(formatDayHours(opening, "de", LABELS)).toBe("9:30 – 16:00");
	});

	it("joins several ranges, and writes a late range with its own end", () => {
		expect(
			formatDayHours(
				day([
					[at(16, 9), at(16, 12)],
					[at(16, 22), at(17, 2)],
				]),
				"en-US",
				LABELS,
			),
		).toBe("9:00 AM – 12:00 PM, 10:00 PM – 2:00 AM");
	});

	it("says closed for a day without hours and all day for one open throughout", () => {
		expect(formatDayHours(day([]), "en-US", LABELS)).toBe("Closed");
		expect(formatDayHours(day([], true), "en-US", LABELS)).toBe("All day");
	});
});

describe("formatDayRanges", () => {
	it("gives each range of a day on its own, for a list that puts one per line", () => {
		expect(
			formatDayRanges(
				day([
					[at(16, 10), at(16, 13)],
					[at(16, 15), at(16, 18)],
				]),
				"en-US",
				LABELS,
			),
		).toEqual(["10:00 AM – 1:00 PM", "3:00 PM – 6:00 PM"]);
	});

	it("gives one line for a closed day and for one open all day", () => {
		expect(formatDayRanges(day([]), "de", LABELS)).toEqual(["Closed"]);
		expect(formatDayRanges(day([], true), "de", LABELS)).toEqual(["All day"]);
	});
});

describe("msUntilNextDay", () => {
	const HOUR = 60 * 60 * 1000;

	beforeEach(() => {
		vi.stubEnv("TZ", "Europe/Berlin");
	});

	afterEach(() => {
		vi.unstubAllEnvs();
	});

	it("counts down to the visitor's next midnight", () => {
		expect(msUntilNextDay(new Date(2026, 11, 16, 23, 59, 30))).toBe(30_000);
		expect(msUntilNextDay(new Date(2026, 11, 16, 12, 0))).toBe(12 * HOUR);
	});

	it("counts a day the clocks change on at its real length", () => {
		// Berlin moves to summer time on Sunday 28 March 2027: 23 hours
		expect(msUntilNextDay(new Date(2027, 2, 28, 0, 0))).toBe(23 * HOUR);
	});
});

describe("weekdayName", () => {
	it("names the day in the language", () => {
		expect(weekdayName(new Date(2026, 11, 16), "en-US")).toBe("Wednesday");
		expect(weekdayName(new Date(2026, 11, 16), "de")).toBe("Mittwoch");
	});
});

describe("openingHoursParts", () => {
	it("splits the raw value into its rules", () => {
		expect(openingHoursParts("We-Fr 09:30-16:00; Sa,Su 09:00-16:00")).toEqual([
			"We-Fr 09:30-16:00",
			"Sa,Su 09:00-16:00",
		]);
		expect(openingHoursParts("Mo-Fr 09:00-17:00;;  ")).toEqual([
			"Mo-Fr 09:00-17:00",
		]);
	});
});
