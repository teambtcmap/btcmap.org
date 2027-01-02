import { describe, expect, it } from "vitest";

import type { Place } from "#lib/types.js";

import { jsonLdScript, placeJsonLd } from "./placeJsonLd";

const url = "https://btcmap.org/merchant/5078";

const alua: Place = {
	id: 5078,
	lat: 51.05,
	lon: 13.75,
	icon: "local_cafe",
	name: "Alua Vegan Catering & Café",
	address: "1 Schützenplatz Dresden 01067",
	description: "Vegan café and catering",
	phone: "+49 351 1234567",
	website: "https://alua.example",
	opening_hours: "We-Fr 09:30-16:00; Sa,Su 09:00-16:00",
	osm_url: "https://www.openstreetmap.org/node/11140596370",
	"osm:amenity": "cafe",
	"osm:addr:street": "Schützenplatz",
	"osm:addr:housenumber": "1",
	"osm:addr:postcode": "01067",
	"osm:addr:city": "Dresden",
	"osm:addr:country": "DE",
	"osm:payment:lightning": "yes",
	"osm:payment:onchain": "yes",
	"osm:payment:lightning_contactless": "yes",
};

const minimal: Place = { id: 1, lat: 1.5, lon: 2.5, icon: "", name: "Shop" };

describe("placeJsonLd", () => {
	it("describes a place as a schema.org business that takes bitcoin", () => {
		expect(placeJsonLd(alua, url)).toEqual({
			"@context": "https://schema.org",
			"@type": "CafeOrCoffeeShop",
			"@id": url,
			url,
			name: "Alua Vegan Catering & Café",
			description: "Vegan café and catering",
			address: {
				"@type": "PostalAddress",
				streetAddress: "Schützenplatz 1",
				postalCode: "01067",
				addressLocality: "Dresden",
				addressCountry: "DE",
			},
			geo: { "@type": "GeoCoordinates", latitude: 51.05, longitude: 13.75 },
			telephone: "+49 351 1234567",
			openingHours: ["We-Fr 09:30-16:00", "Sa,Su 09:00-16:00"],
			paymentAccepted:
				"Bitcoin Lightning, Bitcoin on-chain, Bitcoin Lightning contactless",
			currenciesAccepted: "BTC",
			sameAs: [
				"https://alua.example",
				"https://www.openstreetmap.org/node/11140596370",
			],
		});
	});

	it("leaves out what the place doesn't have", () => {
		expect(placeJsonLd(minimal, url)).toEqual({
			"@context": "https://schema.org",
			"@type": "LocalBusiness",
			"@id": url,
			url,
			name: "Shop",
			geo: { "@type": "GeoCoordinates", latitude: 1.5, longitude: 2.5 },
			paymentAccepted: "Bitcoin",
			currenciesAccepted: "BTC",
		});
	});

	it("picks the schema.org type from the amenity tag", () => {
		const typeOf = (amenity: string) =>
			placeJsonLd({ ...minimal, "osm:amenity": amenity }, url)?.["@type"];
		expect(typeOf("restaurant")).toBe("Restaurant");
		expect(typeOf("fast_food")).toBe("FastFoodRestaurant");
		expect(typeOf("bar")).toBe("BarOrPub");
		expect(typeOf("pub")).toBe("BarOrPub");
		expect(typeOf("ice_cream")).toBe("IceCreamShop");
		expect(typeOf("atm")).toBe("AutomatedTeller");
		expect(typeOf("dentist")).toBe("LocalBusiness");
	});

	it("puts the house number first where the country writes it so", () => {
		const street = (country?: string) => {
			const address = placeJsonLd(
				{
					...minimal,
					"osm:addr:street": "Main Street",
					"osm:addr:housenumber": "12",
					"osm:addr:country": country,
				},
				url,
			)?.address as { streetAddress?: string } | undefined;
			return address?.streetAddress;
		};
		expect(street("US")).toBe("12 Main Street");
		expect(street("gb")).toBe("12 Main Street");
		expect(street("DE")).toBe("Main Street 12");
		expect(street(undefined)).toBe("Main Street 12");
	});

	it("takes the country from the place's country area when the tag is missing", () => {
		expect(
			placeJsonLd(
				{
					...minimal,
					"osm:addr:street": "Jalan Hujan Emas 8",
					"osm:addr:housenumber": "101",
				},
				url,
				"my",
			)?.address,
		).toEqual({
			"@type": "PostalAddress",
			streetAddress: "101 Jalan Hujan Emas 8",
			addressCountry: "MY",
		});
	});

	it("puts the house number first in the US territories too", () => {
		for (const territory of ["gu", "pr", "vi"]) {
			expect(
				placeJsonLd(
					{
						...minimal,
						"osm:addr:street": "E Sunset Blvd",
						"osm:addr:housenumber": "770",
					},
					url,
					territory,
				)?.address,
			).toEqual({
				"@type": "PostalAddress",
				streetAddress: "770 E Sunset Blvd",
				addressCountry: territory.toUpperCase(),
			});
		}
	});

	it("prefers the place's own addr:country tag to its country area", () => {
		expect(
			placeJsonLd(
				{
					...minimal,
					"osm:addr:street": "Schützenplatz",
					"osm:addr:housenumber": "1",
					"osm:addr:country": "DE",
				},
				url,
				"US",
			)?.address,
		).toEqual({
			"@type": "PostalAddress",
			streetAddress: "Schützenplatz 1",
			addressCountry: "DE",
		});
	});

	it("falls back to the address text when the place has no address tags", () => {
		expect(
			placeJsonLd({ ...minimal, address: "1 Schützenplatz Dresden 01067" }, url)
				?.address,
		).toBe("1 Schützenplatz Dresden 01067");
	});

	it("names the payment methods tagged yes, or bitcoin alone", () => {
		const payment = (tags: Partial<Place>) =>
			placeJsonLd({ ...minimal, ...tags }, url)?.paymentAccepted;
		expect(payment({ "osm:payment:onchain": "yes" })).toBe("Bitcoin on-chain");
		expect(payment({ "osm:payment:bitcoin": "yes" })).toBe("Bitcoin");
	});

	it("gives opening hours only when every rule is a plain day range and time", () => {
		const hours = (opening_hours: string) =>
			placeJsonLd({ ...minimal, opening_hours }, url)?.openingHours;
		expect(hours("Mo-Fr 09:00-18:00; Sa 10:00-14:00")).toEqual([
			"Mo-Fr 09:00-18:00",
			"Sa 10:00-14:00",
		]);
		expect(hours("24/7")).toBeUndefined();
		expect(hours("Mo-Fr 09:00-18:00; PH off")).toBeUndefined();
		expect(hours("Mo-Fr 09:00-12:00,13:00-18:00")).toBeUndefined();
	});

	it("gives no opening hours when a later rule replaces an earlier one's day", () => {
		const hours = (opening_hours: string) =>
			placeJsonLd({ ...minimal, opening_hours }, url)?.openingHours;
		// In OSM, Mo-Fr here means evenings only; schema.org would add the lunch
		expect(hours("Mo-Sa 11:30-14:00; Mo-Fr 19:00-22:00")).toBeUndefined();
		expect(hours("Mo-Fr 09:00-18:00; Fr 09:00-14:00")).toBeUndefined();
		expect(hours("Mo,We 09:00-18:00; Tu,Th 10:00-14:00")).toEqual([
			"Mo,We 09:00-18:00",
			"Tu,Th 10:00-14:00",
		]);
	});

	it("handles day ranges that wrap past Sunday", () => {
		const hours = (opening_hours: string) =>
			placeJsonLd({ ...minimal, opening_hours }, url)?.openingHours;
		expect(hours("Fr-Mo 10:00-18:00; Tu-Th 12:00-20:00")).toEqual([
			"Fr-Mo 10:00-18:00",
			"Tu-Th 12:00-20:00",
		]);
		expect(hours("Sa-Mo 10:00-18:00; Mo 12:00-20:00")).toBeUndefined();
	});

	it("gives no opening hours for times past midnight", () => {
		const hours = (opening_hours: string) =>
			placeJsonLd({ ...minimal, opening_hours }, url)?.openingHours;
		expect(hours("Fr,Sa 18:00-26:00")).toBeUndefined();
		expect(hours("Mo-Fr 24:30-25:00")).toBeUndefined();
		expect(hours("Mo-Fr 09:60-18:00")).toBeUndefined();
		expect(hours("Mo-Fr 00:00-24:00")).toEqual(["Mo-Fr 00:00-24:00"]);
	});

	it("links only an http(s) website", () => {
		expect(
			placeJsonLd({ ...minimal, website: "javascript:alert(1)" }, url)?.sameAs,
		).toBeUndefined();
	});

	it("describes nothing for a removed place or one without a name", () => {
		expect(
			placeJsonLd({ ...alua, deleted_at: "2026-10-01T00:00:00Z" }, url),
		).toBeUndefined();
		expect(placeJsonLd({ ...minimal, name: undefined }, url)).toBeUndefined();
	});
});

describe("jsonLdScript", () => {
	it("wraps the data in a JSON-LD script tag that reads back unchanged", () => {
		const data = { name: "Alua Vegan Catering & Café" };
		const tag = jsonLdScript(data);
		const match = tag.match(
			/^<script type="application\/ld\+json">(.*)<\/script>$/s,
		);
		expect(JSON.parse(match?.[1] ?? "")).toEqual(data);
	});

	it("can't be closed early by a name from OSM", () => {
		const name = "</script><script>alert(1)</script><!-- \u2028";
		const tag = jsonLdScript({ name });
		expect(tag.match(/<\/script/gi)).toHaveLength(1);
		expect(tag).not.toContain("<!--");
		expect(tag).not.toContain("\u2028");
		const inner = tag.slice(
			'<script type="application/ld+json">'.length,
			-"</script>".length,
		);
		expect(JSON.parse(inner)).toEqual({ name });
	});
});
