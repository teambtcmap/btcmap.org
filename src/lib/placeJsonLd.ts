import { safeHttpUrl } from "#lib/safeUrl.js";
import type { Place } from "#lib/types.js";

// schema.org structured data for the merchant page: what kind of business a
// place is, where it is, when it opens and that it takes bitcoin. Every value
// comes from OSM, so jsonLdScript escapes the JSON before it goes into HTML.

type JsonLdPlace = Pick<
	Place,
	| "name"
	| "lat"
	| "lon"
	| "address"
	| "description"
	| "phone"
	| "website"
	| "opening_hours"
	| "osm_url"
	| "deleted_at"
	| "osm:amenity"
	| "osm:contact:phone"
	| "osm:contact:website"
	| "osm:addr:street"
	| "osm:addr:housenumber"
	| "osm:addr:postcode"
	| "osm:addr:city"
	| "osm:addr:country"
	| "osm:payment:lightning"
	| "osm:payment:onchain"
	| "osm:payment:lightning_contactless"
>;

const AMENITY_TYPES: Record<string, string> = {
	restaurant: "Restaurant",
	fast_food: "FastFoodRestaurant",
	cafe: "CafeOrCoffeeShop",
	bar: "BarOrPub",
	pub: "BarOrPub",
	ice_cream: "IceCreamShop",
	atm: "AutomatedTeller",
};

// Countries that write the house number before the street ("12 Main
// Street"); elsewhere it follows the street ("Schützenplatz 1")
const NUMBER_FIRST = new Set([
	"US",
	"CA",
	"GB",
	"IE",
	"AU",
	"NZ",
	"ZA",
	"IN",
	"PH",
	"SG",
	"MY",
	"FR",
	"LU",
	"MC",
]);

// Same methods, same order as the page's payment pills. English: structured
// data is read by machines, not by the page's visitors.
const PAYMENT_METHODS = [
	["osm:payment:lightning", "Bitcoin Lightning"],
	["osm:payment:onchain", "Bitcoin on-chain"],
	["osm:payment:lightning_contactless", "Bitcoin Lightning contactless"],
] as const;

// One rule of a plain week: "Mo-Fr 09:00-18:00", "Sa,Su 10:00-14:00". OSM
// allows far more (holidays, "off", several spans, 24/7); a value with any
// other rule gets no openingHours rather than a wrong one.
const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su)";
const DAYS = `${DAY}(?:-${DAY})?`;
const PLAIN_RULE = new RegExp(
	`^${DAYS}(?:,${DAYS})* \\d{2}:\\d{2}-\\d{2}:\\d{2}$`,
);

const openingHours = (value: string | undefined): string[] | undefined => {
	if (!value) return undefined;
	const rules = value
		.split(";")
		.map((rule) => rule.trim())
		.filter(Boolean);
	return rules.length > 0 && rules.every((rule) => PLAIN_RULE.test(rule))
		? rules
		: undefined;
};

// `areaCountry` is the ISO code of the country area the place sits in: only
// about one place in ten has an addr:country tag
const postalAddress = (place: JsonLdPlace, areaCountry?: string) => {
	const street = place["osm:addr:street"];
	const number = place["osm:addr:housenumber"];
	const postcode = place["osm:addr:postcode"];
	const city = place["osm:addr:city"];
	const country = (place["osm:addr:country"] ?? areaCountry)?.toUpperCase();

	if (!street && !number && !postcode && !city) return place.address;

	const streetAddress = (
		country && NUMBER_FIRST.has(country) ? [number, street] : [street, number]
	)
		.filter(Boolean)
		.join(" ");
	return {
		"@type": "PostalAddress",
		...(streetAddress && { streetAddress }),
		...(postcode && { postalCode: postcode }),
		...(city && { addressLocality: city }),
		...(country && { addressCountry: country }),
	};
};

export const placeJsonLd = (
	place: JsonLdPlace,
	url: string,
	areaCountry?: string,
): Record<string, unknown> | undefined => {
	if (place.deleted_at || !place.name) return undefined;

	const methods = PAYMENT_METHODS.filter(([tag]) => place[tag] === "yes").map(
		([, label]) => label,
	);
	const website = safeHttpUrl(place.website ?? place["osm:contact:website"]);
	const sameAs = [website, place.osm_url].filter(
		(link): link is string => !!link,
	);
	const telephone = place.phone ?? place["osm:contact:phone"];
	const address = postalAddress(place, areaCountry);
	const hours = openingHours(place.opening_hours);

	return {
		"@context": "https://schema.org",
		"@type": AMENITY_TYPES[place["osm:amenity"] ?? ""] ?? "LocalBusiness",
		"@id": url,
		url,
		name: place.name,
		...(place.description && { description: place.description }),
		...(address && { address }),
		geo: {
			"@type": "GeoCoordinates",
			latitude: place.lat,
			longitude: place.lon,
		},
		...(telephone && { telephone }),
		...(hours && { openingHours: hours }),
		paymentAccepted: methods.length > 0 ? methods.join(", ") : "Bitcoin",
		currenciesAccepted: "BTC",
		...(sameAs.length > 0 && { sameAs }),
	};
};

// `<`, `>` and `&` as \u escapes: a name holding "</script>" or "<!--" can't
// end the tag or open a comment, and JSON.parse reads the same string back.
// U+2028 and U+2029 too, which older parsers took for line ends.
const UNSAFE = /[<>&\u2028\u2029]/g;

export const jsonLdScript = (data: Record<string, unknown>): string => {
	const json = JSON.stringify(data).replace(
		UNSAFE,
		(char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
	);
	return `<script type="application/ld+json">${json}</script>`;
};
