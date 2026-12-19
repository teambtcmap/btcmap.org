import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";

import en from "#lib/i18n/locales/en.json";
import {
	PLACE_CATEGORY_VALUES,
	placeCategoryKey,
	placeFeatures,
} from "#lib/placeKind.js";

describe("placeCategoryKey", () => {
	it("names the category from the amenity tag", () => {
		expect(placeCategoryKey({ "osm:amenity": "cafe" })).toBe(
			"placeKind.amenity.cafe",
		);
	});

	it("prefers a known amenity to a known shop", () => {
		expect(
			placeCategoryKey({ "osm:amenity": "atm", "osm:shop": "supermarket" }),
		).toBe("placeKind.amenity.atm");
	});

	it("falls through an unknown amenity to the next tag", () => {
		expect(
			placeCategoryKey({ "osm:amenity": "studio", "osm:shop": "bakery" }),
		).toBe("placeKind.shop.bakery");
	});

	it("reads tourism, leisure, craft and office tags", () => {
		expect(placeCategoryKey({ "osm:tourism": "hotel" })).toBe(
			"placeKind.tourism.hotel",
		);
		expect(placeCategoryKey({ "osm:leisure": "fitness_centre" })).toBe(
			"placeKind.leisure.fitness_centre",
		);
		expect(placeCategoryKey({ "osm:craft": "photographer" })).toBe(
			"placeKind.craft.photographer",
		);
		expect(placeCategoryKey({ "osm:office": "lawyer" })).toBe(
			"placeKind.office.lawyer",
		);
	});

	it("is typed as the keys it can name, not any string", () => {
		type CategoryKey = NonNullable<ReturnType<typeof placeCategoryKey>>;
		expectTypeOf<"placeKind.amenity.cafe">().toExtend<CategoryKey>();
		expectTypeOf<"placeKind.tourism.hotel">().toExtend<CategoryKey>();
		expectTypeOf<"placeKind.amenity.hotel">().not.toExtend<CategoryKey>();
		expectTypeOf<string>().not.toExtend<CategoryKey>();
	});

	it("gives nothing for values without a label", () => {
		expect(placeCategoryKey({ "osm:shop": "yes" })).toBeUndefined();
		expect(placeCategoryKey({ "osm:amenity": "toString" })).toBeUndefined();
		expect(placeCategoryKey({})).toBeUndefined();
	});

	it("has an English label for every value it names, and no label it can't name", () => {
		const { feature: _feature, features: _features, ...labels } = en.placeKind;
		const labelled = Object.fromEntries(
			Object.entries(labels).map(([tag, group]) => [
				tag,
				Object.keys(group).sort(),
			]),
		);
		const named = Object.fromEntries(
			Object.entries(PLACE_CATEGORY_VALUES).map(([tag, values]) => [
				tag,
				[...values].sort(),
			]),
		);
		expect(labelled).toEqual(named);
	});
});

describe("placeFeatures", () => {
	it("lists what a vegan café with step-free access and a terrace offers", () => {
		expect(
			placeFeatures({
				"osm:diet:vegan": "only",
				"osm:diet:vegetarian": "only",
				"osm:wheelchair": "yes",
				"osm:outdoor_seating": "yes",
				"osm:internet_access": "no",
			}),
		).toEqual(["vegan", "wheelchair", "outdoorSeating"]);
	});

	it("tells an all-vegetarian place with vegan dishes from one with both on the side", () => {
		expect(
			placeFeatures({
				"osm:diet:vegan": "yes",
				"osm:diet:vegetarian": "only",
			}),
		).toEqual(["vegetarian", "veganOptions"]);
		expect(
			placeFeatures({ "osm:diet:vegan": "yes", "osm:diet:vegetarian": "yes" }),
		).toEqual(["veganOptions", "vegetarianOptions"]);
		expect(placeFeatures({ "osm:diet:vegetarian": "yes" })).toEqual([
			"vegetarianOptions",
		]);
	});

	it("ignores diet values that promise nothing", () => {
		expect(
			placeFeatures({
				"osm:diet:vegan": "no",
				"osm:diet:vegetarian": "limited",
			}),
		).toEqual([]);
	});

	it("says how far a wheelchair gets in", () => {
		expect(placeFeatures({ "osm:wheelchair": "limited" })).toEqual([
			"wheelchairLimited",
		]);
		expect(placeFeatures({ "osm:wheelchair": "no" })).toEqual(["noWheelchair"]);
		// designated: built for wheelchairs, more than yes
		expect(placeFeatures({ "osm:wheelchair": "designated" })).toEqual([
			"wheelchair",
		]);
	});

	it("counts seating outside whatever kind it names, but not a stray value", () => {
		// The values in use besides yes (Dec 2026): where the seats are
		for (const value of [
			"yes",
			"only",
			"terrace",
			"sidewalk",
			"patio",
			"garden",
			"pedestrian_zone",
			"street",
		]) {
			expect(placeFeatures({ "osm:outdoor_seating": value })).toEqual([
				"outdoorSeating",
			]);
		}
		expect(placeFeatures({ "osm:outdoor_seating": "no" })).toEqual([]);
		expect(
			placeFeatures({
				"osm:outdoor_seating": "https://example.com/#order-menu",
			}),
		).toEqual([]);
	});

	it("tells takeaway from takeaway only, and counts any delivery", () => {
		expect(placeFeatures({ "osm:takeaway": "yes" })).toEqual(["takeaway"]);
		expect(placeFeatures({ "osm:takeaway": "only" })).toEqual(["takeawayOnly"]);
		expect(placeFeatures({ "osm:delivery": "only" })).toEqual(["delivery"]);
		expect(
			placeFeatures({ "osm:takeaway": "no", "osm:delivery": "no" }),
		).toEqual([]);
	});

	it("calls wireless internet Wi-Fi and any other kind internet access", () => {
		expect(placeFeatures({ "osm:internet_access": "wlan" })).toEqual(["wifi"]);
		expect(placeFeatures({ "osm:internet_access": "yes" })).toEqual([
			"internet",
		]);
		expect(placeFeatures({ "osm:internet_access": "terminal" })).toEqual([
			"internet",
		]);
	});

	it("keeps one order: diet, access, seating, takeaway, delivery, internet", () => {
		expect(
			placeFeatures({
				"osm:internet_access": "wlan",
				"osm:delivery": "yes",
				"osm:takeaway": "yes",
				"osm:outdoor_seating": "yes",
				"osm:wheelchair": "yes",
				"osm:diet:vegetarian": "yes",
			}),
		).toEqual([
			"vegetarianOptions",
			"wheelchair",
			"outdoorSeating",
			"takeaway",
			"delivery",
			"wifi",
		]);
	});

	it("has an English label for every feature", () => {
		const all = placeFeatures({
			"osm:diet:vegan": "only",
			"osm:wheelchair": "yes",
			"osm:outdoor_seating": "yes",
			"osm:takeaway": "yes",
			"osm:delivery": "yes",
			"osm:internet_access": "wlan",
		});
		const labels: Record<string, string> = en.placeKind.feature;
		for (const feature of all) expect(labels[feature]).toBeTruthy();
	});
});

describe("placeKind translations", () => {
	it("has the same placeKind keys in every locale", () => {
		const dir = join(import.meta.dirname, "i18n/locales");
		const keys = (value: unknown, prefix = ""): string[] =>
			typeof value === "object" && value
				? Object.entries(value).flatMap(([key, child]) =>
						keys(child, `${prefix}${key}.`),
					)
				: [prefix.slice(0, -1)];
		const expected = keys(en.placeKind).sort();
		for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
			const locale = JSON.parse(readFileSync(join(dir, file), "utf8"));
			expect(keys(locale.placeKind).sort(), file).toEqual(expected);
		}
	});
});
