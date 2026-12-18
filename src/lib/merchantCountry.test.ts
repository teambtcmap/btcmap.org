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

	it("skips an area without an alias, which has no page to link", () => {
		expect(merchantCountry([area("", { name: "Nowhere" })])).toBeUndefined();
	});
});
