import { get } from "svelte/store";
import { _, addMessages, init, locale } from "svelte-i18n";
import { beforeAll, describe, expect, it } from "vitest";

import de from "#lib/i18n/locales/de.json";
import en from "#lib/i18n/locales/en.json";
import type { Place } from "#lib/types.js";

import { merchantCanonicalUrl, merchantMetaDescription } from "./merchantMeta";

beforeAll(() => {
	addMessages("en", en);
	addMessages("de", de);
	init({ fallbackLocale: "en", initialLocale: "en" });
});

// Translate with the real locale files, so a missing key fails the test
const describeIn = async (
	lang: "en" | "de",
	place: Partial<Place>,
	name = "Alua Vegan Catering & Café",
) => {
	await locale.set(lang);
	const format = get(_);
	return merchantMetaDescription(
		place,
		name,
		(key, values) => format(key, { values }),
		lang,
	);
};

const alua: Partial<Place> = {
	address: "1 Schützenplatz Dresden 01067",
	verified_at: "2026-08-23",
	"osm:payment:lightning": "yes",
	"osm:payment:onchain": "yes",
	"osm:payment:lightning_contactless": "yes",
};

describe("merchantCanonicalUrl", () => {
	it("points at the numeric place id on btcmap.org", () => {
		expect(merchantCanonicalUrl(5078)).toBe("https://btcmap.org/merchant/5078");
	});
});

describe("merchantMetaDescription", () => {
	it("names the payment methods, the address and the verified date", async () => {
		expect(await describeIn("en", alua)).toBe(
			"Alua Vegan Catering & Café accepts bitcoin (Lightning, On-chain, Contactless). Address: 1 Schützenplatz Dresden 01067. Last verified on 23 August 2026.",
		);
	});

	it("writes it in the app language", async () => {
		expect(await describeIn("de", alua)).toBe(
			"Alua Vegan Catering & Café akzeptiert Bitcoin (Lightning, On-Chain, Kontaktlos). Adresse: 1 Schützenplatz Dresden 01067. Zuletzt verifiziert am 23. August 2026.",
		);
	});

	it("lists only the methods tagged yes, in the order the page shows them", async () => {
		expect(
			await describeIn("en", {
				"osm:payment:onchain": "yes",
				"osm:payment:lightning": "yes",
			}),
		).toBe("Alua Vegan Catering & Café accepts bitcoin (Lightning, On-chain).");
	});

	it("says bitcoin without a list when no method is tagged", async () => {
		expect(await describeIn("en", { "osm:payment:bitcoin": "yes" })).toBe(
			"Alua Vegan Catering & Café accepts bitcoin.",
		);
	});

	it("leaves out the address and the date when the place has none", async () => {
		expect(await describeIn("en", { "osm:payment:lightning": "yes" })).toBe(
			"Alua Vegan Catering & Café accepts bitcoin (Lightning).",
		);
	});

	it("doesn't double the full stop after an address that ends in one", async () => {
		expect(
			await describeIn("en", { address: "Main St. 1, Springfield." }),
		).toBe(
			"Alua Vegan Catering & Café accepts bitcoin. Address: Main St. 1, Springfield.",
		);
	});

	it("says a removed place may no longer accept bitcoin, and nothing else", async () => {
		expect(
			await describeIn("en", { ...alua, deleted_at: "2026-10-01T00:00:00Z" }),
		).toBe(
			"Alua Vegan Catering & Café has been removed from BTC Map and may no longer accept bitcoin.",
		);
	});

	it("stays within 200 characters, cut at a word", async () => {
		const description = await describeIn("en", alua, "Café ".repeat(40).trim());
		expect(Array.from(description).length).toBeLessThanOrEqual(200);
		expect(description.endsWith("…")).toBe(true);
		expect(description).not.toMatch(/Caf…$/);
	});
});
