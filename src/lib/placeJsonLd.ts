import { OSM_DAYS } from "#lib/openingHours.js";
import { safeHttpUrl } from "#lib/safeUrl.js";
import type { MerchantPageData, Place } from "#lib/types.js";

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
	// US territories are country areas of their own
	"GU",
	"PR",
	"VI",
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
type OsmDay = (typeof OSM_DAYS)[number];
const DAY = `(?:${OSM_DAYS.join("|")})`;
const DAYS = `${DAY}(?:-${DAY})?`;
const PLAIN_RULE = new RegExp(
	`^(${DAYS}(?:,${DAYS})*) (\\d{2}):(\\d{2})-(\\d{2}):(\\d{2})$`,
);

const DAY_INDEX = new Map<string, number>(OSM_DAYS.map((day, i) => [day, i]));

// "Fr-Mo" is Fr, Sa, Su and Mo
const ruleDays = (list: string): OsmDay[] =>
	list.split(",").flatMap((range) => {
		const [from = "", to = from] = range.split("-");
		const start = DAY_INDEX.get(from) ?? 0;
		const end = DAY_INDEX.get(to) ?? 0;
		const length = ((end - start + 7) % 7) + 1;
		return Array.from({ length }, (_, i) => OSM_DAYS[(start + i) % 7]);
	});

// 00:00 to 24:00: OSM writes past midnight as 26:00, schema.org doesn't
const isClockTime = (hours = "", minutes = ""): boolean =>
	Number(minutes) < 60 && Number(hours) * 60 + Number(minutes) <= 24 * 60;

const plainOpeningHoursRules = (
	value: string | undefined,
): string[] | undefined => {
	if (!value) return undefined;
	const rules = value
		.split(";")
		.map((rule) => rule.trim())
		.filter(Boolean);
	if (rules.length === 0) return undefined;

	// In OSM a later rule replaces an earlier one for the days they share;
	// schema.org adds them up, so a shared day would gain hours it hasn't
	const covered = new Set<OsmDay>();
	for (const rule of rules) {
		const match = PLAIN_RULE.exec(rule);
		if (!match) return undefined;
		const [, days = "", fromHours, fromMinutes, toHours, toMinutes] = match;
		if (
			!isClockTime(fromHours, fromMinutes) ||
			!isClockTime(toHours, toMinutes)
		) {
			return undefined;
		}
		const ruleDaySet = new Set(ruleDays(days));
		if ([...ruleDaySet].some((day) => covered.has(day))) return undefined;
		for (const day of ruleDaySet) covered.add(day);
	}
	return rules;
};

// `areaCountry` is the ISO code of the country area the place sits in: only
// about one place in ten has an addr:country tag
const postalAddress = (
	place: JsonLdPlace,
	areaCountry: MerchantPageData["countryCode"],
) => {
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
	areaCountry?: MerchantPageData["countryCode"],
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
	const hours = plainOpeningHoursRules(place.opening_hours);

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
