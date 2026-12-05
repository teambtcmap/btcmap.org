import { describe, expect, it } from "vitest";

import { getCountryName, savedAreaNames } from "./countryNames";

describe("getCountryName", () => {
	describe("locale mapping", () => {
		it("returns fallback for English locale (no ISO lookup)", async () => {
			expect(await getCountryName("ZA", "en", "South Africa")).toBe(
				"South Africa",
			);
			expect(await getCountryName("US", "en", "United States")).toBe(
				"United States",
			);
		});

		it("maps pt-BR to pt and returns translated name", async () => {
			const result = await getCountryName("ZA", "pt-BR", "South Africa");
			expect(result).toBe("África do Sul");
		});

		it("maps bg and returns translated name", async () => {
			const result = await getCountryName("ZA", "bg", "South Africa");
			expect(result).toBe("Южна Африка");
		});

		it.each([
			["de", "Südafrika"],
			["ru", "ЮАР"],
			["es", "Sudáfrica"],
			["it", "Sudafrica"],
		])("returns the translated name for %s", async (locale, name) => {
			expect(await getCountryName("ZA", locale, "South Africa")).toBe(name);
		});

		it("falls back to en for unknown locale", async () => {
			expect(await getCountryName("ZA", "invalid-locale", "South Africa")).toBe(
				"South Africa",
			);
		});
	});

	describe("fallback behavior", () => {
		it("returns fallback for unknown country code", async () => {
			expect(await getCountryName("XX", "pt-BR", "Unknown")).toBe("Unknown");
		});

		it("returns fallback on error (e.g. invalid code)", async () => {
			expect(await getCountryName("", "pt-BR", "Default")).toBe("Default");
		});
	});

	describe("locale registration", () => {
		it("returns same result on repeated calls (locales cached)", async () => {
			const first = await getCountryName("BR", "pt-BR", "Brazil");
			const second = await getCountryName("BR", "pt-BR", "Brazil");
			expect(first).toBe(second);
			expect(first).toBe("Brasil");
		});
	});
});

describe("savedAreaNames", () => {
	const germany = { id: 1, name: "Germany", type: "country", url_alias: "de" };
	const community = {
		id: 2,
		name: "Bitcoin Bulgaria",
		type: "community",
		url_alias: "bitcoin-bulgaria",
	};

	it.each([
		["de", "Deutschland"],
		["fr", "Allemagne"],
		["ru", "Германия"],
	])("names a country in %s as its own page does", async (locale, name) => {
		expect((await savedAreaNames([germany], locale)).get(1)).toBe(name);
	});

	it("keeps the OSM name of a country in English", async () => {
		expect((await savedAreaNames([germany], "en")).get(1)).toBe("Germany");
	});

	// The library's name beats the alias the page would fall back to
	it("names a country from its code when the API name is empty", async () => {
		const unnamed = { ...germany, id: 5, name: "" };
		expect((await savedAreaNames([unnamed], "fr")).get(5)).toBe("Allemagne");
		expect((await savedAreaNames([unnamed], "en")).get(5)).toBe("");
	});

	// The saved page links it to /country/…, so it is named as a country too
	it("names an area with no type as a country", async () => {
		const untyped = { ...germany, id: 6, type: "" };
		expect((await savedAreaNames([untyped], "fr")).get(6)).toBe("Allemagne");
	});

	it("keeps the name of a community", async () => {
		expect((await savedAreaNames([community], "de")).get(2)).toBe(
			"Bitcoin Bulgaria",
		);
	});

	it("keeps the name of a community whose alias is a country code", async () => {
		const short = {
			...community,
			id: 4,
			name: "Bitcoin Berlin",
			url_alias: "de",
		};
		expect((await savedAreaNames([short], "fr")).get(4)).toBe("Bitcoin Berlin");
	});

	it("keeps the OSM name of a country code the library does not know", async () => {
		const unknown = { ...germany, id: 3, name: "Somewhere", url_alias: "xx" };
		expect((await savedAreaNames([unknown], "de")).get(3)).toBe("Somewhere");
	});

	it("names every area of the list", async () => {
		const names = await savedAreaNames([germany, community], "de");
		expect([...names]).toEqual([
			[1, "Deutschland"],
			[2, "Bitcoin Bulgaria"],
		]);
	});
});
