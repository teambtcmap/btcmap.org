import { beforeEach, describe, expect, it, vi } from "vitest";

import { getPlaceDetails } from "#lib/placeDetails.js";
import type { Place } from "#lib/types.js";

import { loadPlaceNames, placeLabel } from "./placeLabel";

vi.mock("#lib/placeDetails.js", () => ({ getPlaceDetails: vi.fn() }));

const t = (key: string, options: { values: { id: number } }) =>
	`t:${key}:${options.values.id}`;

const place = (id: number, extra: Partial<Place> = {}) =>
	({ id, lat: 0, lon: 0, icon: "store", ...extra }) as Place;

describe("placeLabel", () => {
	it("prefers the name in the display language", () => {
		const brewery = place(20423, {
			name: "Chit Hole Phuket Brewery",
			localized_name: { th: "ชิตโฮล" },
		});
		expect(placeLabel(brewery, 20423, "th", t)).toBe("ชิตโฮล");
		expect(placeLabel(brewery, 20423, "de", t)).toBe(
			"Chit Hole Phuket Brewery",
		);
	});

	it("numbers a place that's gone, unnamed or not loaded yet", () => {
		expect(placeLabel(undefined, 1, "en", t)).toBe("t:merchant.fallbackName:1");
		expect(placeLabel(place(18722, { name: "" }), 18722, "en", t)).toBe(
			"t:merchant.fallbackName:18722",
		);
		// A $places row from the bulk feed carries no name
		expect(placeLabel(place(18722), 18722, "en", t)).toBe(
			"t:merchant.fallbackName:18722",
		);
	});
});

describe("loadPlaceNames", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	it("looks up each place once, skipping places the store already names", async () => {
		vi.mocked(getPlaceDetails).mockImplementation(async (id) =>
			place(id, { name: `Place ${id}` }),
		);
		const known = new Map([
			[1, place(1, { name: "Known" })],
			[2, place(2)],
		]);
		const found: Place[] = [];

		await loadPlaceNames([1, 2, 2, 3], known, (p) => found.push(p));

		expect(vi.mocked(getPlaceDetails).mock.calls.map(([id]) => id)).toEqual([
			2, 3,
		]);
		expect(found.map((p) => p.name)).toEqual(["Place 2", "Place 3"]);
	});

	it("leaves out a place whose lookup fails, so it keeps its number", async () => {
		vi.mocked(getPlaceDetails).mockImplementation(async (id) => {
			if (id === 2) throw new Error("404");
			return place(id, { name: `Place ${id}` });
		});
		const found: Place[] = [];

		await loadPlaceNames([2, 3], new Map(), (p) => found.push(p));

		expect(found.map((p) => p.id)).toEqual([3]);
	});

	it("asks for at most four places at a time", async () => {
		let inFlight = 0;
		let most = 0;
		vi.mocked(getPlaceDetails).mockImplementation(async (id) => {
			inFlight++;
			most = Math.max(most, inFlight);
			await new Promise((resolve) => setTimeout(resolve, 1));
			inFlight--;
			return place(id, { name: `Place ${id}` });
		});
		const found: Place[] = [];
		const ids = Array.from({ length: 10 }, (_, i) => i + 1);

		await loadPlaceNames(ids, new Map(), (p) => found.push(p));

		expect(most).toBe(4);
		expect(found).toHaveLength(10);
	});
});
