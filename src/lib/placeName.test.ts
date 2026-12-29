import { describe, expect, it } from "vitest";

import { mapTabTitle, nameInLanguage } from "#lib/placeName.js";
import type { Place } from "#lib/types.js";

const place = (extra: Partial<Place> = {}) =>
	({ id: 1, lat: 0, lon: 0, icon: "store", ...extra }) as Place;

describe("nameInLanguage", () => {
	it("gives the name in the language where the place has one", () => {
		expect(
			nameInLanguage("Cafe One", { de: "Café Eins", ru: "Кафе Один" }, "de"),
		).toBe("Café Eins");
	});

	it("falls back to the name when the language has none", () => {
		expect(nameInLanguage("Cafe One", { ru: "Кафе Один" }, "de")).toBe(
			"Cafe One",
		);
		expect(nameInLanguage("Cafe One", undefined, "de")).toBe("Cafe One");
	});

	it("takes an empty name in the language for none", () => {
		expect(nameInLanguage("Cafe One", { de: "" }, "de")).toBe("Cafe One");
	});

	it("has no name when the place has none at all", () => {
		expect(nameInLanguage(undefined, undefined, "de")).toBeUndefined();
	});
});

describe("mapTabTitle", () => {
	it("names the place in the app language", () => {
		const cafe = place({
			name: "Cafe One",
			localized_name: { de: "Café Eins" },
		});
		expect(mapTabTitle(cafe, "de")).toBe("Café Eins - BTC Map");
		expect(mapTabTitle(cafe, "fr")).toBe("Cafe One - BTC Map");
	});

	it("is the site's title while the drawer shows no place", () => {
		expect(mapTabTitle(null, "en")).toBe("BTC Map");
	});

	it("is the site's title for a place without a name", () => {
		// The bulk feed's rows carry no names: the drawer shows one until its
		// details have loaded
		expect(mapTabTitle(place(), "en")).toBe("BTC Map");
		expect(mapTabTitle(place({ name: "" }), "en")).toBe("BTC Map");
	});
});
