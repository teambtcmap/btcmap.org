import { describe, expect, it } from "vitest";

import { nameInLanguage } from "#lib/placeName.js";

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
