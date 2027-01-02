import { describe, expect, it } from "vitest";

import { merchantCountry, merchantCountryCode } from "#lib/merchantCountry.js";

import type { PlaceArea } from "$types/btcmap-api/PlaceArea";

const area = (alias: string, tags: PlaceArea["tags"]): PlaceArea => ({
	id: 220,
	alias,
	tags,
	created_at: "2023-01-01T00:00:00Z",
	updated_at: "2026-12-01T00:00:00Z",
});

// A country area with the tags its country page needs
const country = (
	alias: string,
	name: string,
	tags: PlaceArea["tags"] = {},
): PlaceArea =>
	area(alias, {
		type: "country",
		name,
		url_alias: alias,
		continent: "Europe",
		...tags,
	});

describe("merchantCountry", () => {
	it("takes the alias and OSM name of the place's country area", () => {
		expect(merchantCountry([country("de", "Germany")])).toEqual({
			alias: "de",
			name: "Germany",
		});
	});

	it("has no country when the place sits in none", () => {
		expect(merchantCountry([])).toBeUndefined();
	});

	it("takes the smallest country of a place in several, whatever their order", () => {
		const puertoRico = country("pr", "Puerto Rico", { area_km2: 8963.48 });
		const unitedStates = country("us", "United States of America", {
			area_km2: 9460550.49,
		});
		expect(merchantCountry([puertoRico, unitedStates])?.alias).toBe("pr");
		expect(merchantCountry([unitedStates, puertoRico])?.alias).toBe("pr");
	});

	it("ranks a country without a usable size after the sized ones", () => {
		const unsized = country("xx", "Unsized");
		const guam = country("gu", "Guam", { area_km2: 544.94 });
		expect(merchantCountry([unsized, guam])?.alias).toBe("gu");
		expect(merchantCountry([unsized])?.alias).toBe("xx");
	});

	it("skips an area without an alias, which has no page to link", () => {
		expect(merchantCountry([country("", "Nowhere")])).toBeUndefined();
	});

	it("links no country whose page would answer 404", () => {
		// Mauritius, the Maldives, Saint Helena and the Seychelles sit in the
		// "Seven seas" continent, which the country pages don't take
		expect(
			merchantCountry([
				country("mu", "Mauritius", { continent: "Seven seas (open ocean)" }),
			]),
		).toBeUndefined();
		expect(
			merchantCountry([area("my", { type: "country", continent: "Asia" })]),
		).toBeUndefined();
		expect(
			merchantCountry([country("my", "Malaysia", { url_alias: undefined })]),
		).toBeUndefined();
	});

	it("falls back to the larger country when the smaller one's page wouldn't open", () => {
		const territory = country("xt", "Territory", {
			area_km2: 100,
			continent: "Seven seas (open ocean)",
		});
		const mainland = country("xm", "Mainland", { area_km2: 100000 });
		expect(merchantCountry([territory, mainland])?.alias).toBe("xm");
	});
});

describe("merchantCountryCode", () => {
	it("takes the smallest country of a place in several, whatever their order", () => {
		const puertoRico = country("pr", "Puerto Rico", { area_km2: 8963.48 });
		const unitedStates = country("us", "United States of America", {
			area_km2: 9460550.49,
		});
		expect(merchantCountryCode([puertoRico, unitedStates])).toBe("pr");
		expect(merchantCountryCode([unitedStates, puertoRico])).toBe("pr");
	});

	it("keeps the code of a country whose page wouldn't open", () => {
		const territory = country("xt", "Territory", {
			area_km2: 100,
			continent: "Seven seas (open ocean)",
		});
		const mainland = country("xm", "Mainland", { area_km2: 100000 });
		expect(merchantCountryCode([mainland, territory])).toBe("xt");
	});

	it("has no code when no country area has an alias", () => {
		expect(merchantCountryCode([])).toBeUndefined();
		expect(merchantCountryCode([country("", "Nowhere")])).toBeUndefined();
	});
});
