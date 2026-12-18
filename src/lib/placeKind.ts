import type { Place } from "#lib/types.js";

// What kind of place it is and what it offers, read from its OSM tags, for
// the place page (#1778). Both give translation keys under `placeKind`, so
// every value here needs a label in every locale (placeKind.test.ts checks).

type PlaceKindTags = Pick<
	Place,
	| "osm:amenity"
	| "osm:shop"
	| "osm:tourism"
	| "osm:leisure"
	| "osm:craft"
	| "osm:office"
	| "osm:diet:vegan"
	| "osm:diet:vegetarian"
	| "osm:wheelchair"
	| "osm:outdoor_seating"
	| "osm:takeaway"
	| "osm:delivery"
	| "osm:internet_access"
>;

// The tags a category comes from, strongest first, with the values that have
// a label: the common ones on BTC Map, about 72% of its places. The rest get
// no category line rather than a raw OSM value in the wrong language.
export const PLACE_CATEGORY_VALUES = {
	amenity: [
		"restaurant",
		"atm",
		"fuel",
		"cafe",
		"fast_food",
		"bar",
		"bureau_de_change",
		"ice_cream",
		"pub",
		"dentist",
		"doctors",
		"clinic",
		"pharmacy",
		"car_wash",
		"marketplace",
		"car_rental",
		"taxi",
		"veterinary",
		"bank",
	],
	shop: [
		"hairdresser",
		"supermarket",
		"car_repair",
		"clothes",
		"convenience",
		"beauty",
		"department_store",
		"farm",
		"tattoo",
		"jewelry",
		"bakery",
		"massage",
		"computer",
		"alcohol",
		"electronics",
		"gift",
		"mobile_phone",
		"furniture",
		"car",
		"butcher",
		"shoes",
		"florist",
		"pet",
		"sports",
		"hardware",
		"travel_agency",
	],
	tourism: ["hotel", "guest_house", "apartment", "hostel", "chalet"],
	leisure: ["fitness_centre"],
	craft: ["electronics_repair", "photographer"],
	office: ["lawyer", "estate_agent"],
} as const satisfies Record<string, readonly string[]>;

type CategoryTag = keyof typeof PLACE_CATEGORY_VALUES;

const CATEGORY_TAGS: readonly CategoryTag[] = [
	"amenity",
	"shop",
	"tourism",
	"leisure",
	"craft",
	"office",
];

export const placeCategoryKey = (place: PlaceKindTags): string | undefined => {
	for (const tag of CATEGORY_TAGS) {
		const value = place[`osm:${tag}`];
		const values: readonly string[] = PLACE_CATEGORY_VALUES[tag];
		if (value && values.includes(value)) return `placeKind.${tag}.${value}`;
	}
	return undefined;
};

// Each has a label under placeKind.feature.<name>
export type PlaceFeature =
	| "vegan"
	| "vegetarian"
	| "veganOptions"
	| "vegetarianOptions"
	| "wheelchair"
	| "wheelchairLimited"
	| "noWheelchair"
	| "outdoorSeating"
	| "takeaway"
	| "takeawayOnly"
	| "delivery"
	| "wifi"
	| "internet";

const dietFeatures = (place: PlaceKindTags): PlaceFeature[] => {
	const vegan = place["osm:diet:vegan"];
	const vegetarian = place["osm:diet:vegetarian"];
	// A vegan place is vegetarian too: one chip says both
	if (vegan === "only") return ["vegan"];
	const features: PlaceFeature[] = [];
	if (vegetarian === "only") features.push("vegetarian");
	if (vegan === "yes") features.push("veganOptions");
	if (vegetarian === "yes") features.push("vegetarianOptions");
	return features;
};

const WHEELCHAIR: Record<string, PlaceFeature> = {
	yes: "wheelchair",
	limited: "wheelchairLimited",
	no: "noWheelchair",
};

const TAKEAWAY: Record<string, PlaceFeature> = {
	yes: "takeaway",
	only: "takeawayOnly",
};

// internet_access=yes doesn't say how; wired and terminal aren't Wi-Fi
const INTERNET: Record<string, PlaceFeature> = {
	wlan: "wifi",
	yes: "internet",
	wired: "internet",
	terminal: "internet",
};

const lookup = (
	table: Record<string, PlaceFeature>,
	value: string | undefined,
): PlaceFeature[] =>
	value && Object.hasOwn(table, value) ? [table[value]] : [];

export const placeFeatures = (place: PlaceKindTags): PlaceFeature[] => {
	const delivery = place["osm:delivery"];
	return [
		...dietFeatures(place),
		...lookup(WHEELCHAIR, place["osm:wheelchair"]),
		...(place["osm:outdoor_seating"] === "yes"
			? (["outdoorSeating"] as const)
			: []),
		...lookup(TAKEAWAY, place["osm:takeaway"]),
		...(delivery === "yes" || delivery === "only"
			? (["delivery"] as const)
			: []),
		...lookup(INTERNET, place["osm:internet_access"]),
	];
};
