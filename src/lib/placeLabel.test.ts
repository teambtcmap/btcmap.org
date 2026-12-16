import { describe, expect, it } from "vitest";

import type { Place } from "#lib/types.js";

import { placeLabel } from "./placeLabel";

const t = (key: string, options: { values: { id: number } }) =>
	`t:${key}:${options.values.id}`;

const places = new Map([
	[20423, { id: 20423, name: "Chit Hole Phuket Brewery" } as Place],
	[18722, { id: 18722, name: "" } as Place],
]);

describe("placeLabel", () => {
	it("names a synced place", () => {
		expect(placeLabel(places, 20423, t)).toBe("Chit Hole Phuket Brewery");
	});

	it("numbers a place that's gone or not synced yet", () => {
		expect(placeLabel(places, 1, t)).toBe("t:merchant.fallbackName:1");
	});

	it("numbers a place without a name", () => {
		expect(placeLabel(places, 18722, t)).toBe("t:merchant.fallbackName:18722");
	});
});
