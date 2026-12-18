import { describe, expect, it } from "vitest";

import { merchantCountry } from "#lib/merchantCountry.js";

import type { PlaceArea } from "$types/btcmap-api/PlaceArea";

const area = (alias: string, tags: PlaceArea["tags"]): PlaceArea => ({
	id: 220,
	alias,
	tags,
	created_at: "2023-01-01T00:00:00Z",
	updated_at: "2026-12-01T00:00:00Z",
});

describe("merchantCountry", () => {
	it("takes the alias and OSM name of the place's country area", () => {
		expect(
			merchantCountry([area("de", { type: "country", name: "Germany" })]),
		).toEqual({ alias: "de", name: "Germany" });
	});

	it("has no country when the place sits in none", () => {
		expect(merchantCountry([])).toBeUndefined();
	});

	it("names the country by its code when the area has no usable name", () => {
		expect(merchantCountry([area("my", { type: "country" })])).toEqual({
			alias: "my",
			name: "MY",
		});
		expect(merchantCountry([area("my", { name: 42 })])?.name).toBe("MY");
		expect(merchantCountry([area("my", { name: "" })])?.name).toBe("MY");
	});

	it("takes the smallest country of a place in several, whatever their order", () => {
		const puertoRico = area("pr", { name: "Puerto Rico", area_km2: 8963.48 });
		const unitedStates = area("us", {
			name: "United States of America",
			area_km2: 9460550.49,
		});
		expect(merchantCountry([puertoRico, unitedStates])?.alias).toBe("pr");
		expect(merchantCountry([unitedStates, puertoRico])?.alias).toBe("pr");
	});

	it("ranks a country without a usable size after the sized ones", () => {
		const unsized = area("xx", { name: "Unsized" });
		const guam = area("gu", { name: "Guam", area_km2: 544.94 });
		expect(merchantCountry([unsized, guam])?.alias).toBe("gu");
		expect(merchantCountry([unsized])?.alias).toBe("xx");
	});

	it("skips an area without an alias, which has no page to link", () => {
		expect(merchantCountry([area("", { name: "Nowhere" })])).toBeUndefined();
	});
});
