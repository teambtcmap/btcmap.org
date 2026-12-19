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

// The i18n key of each category, e.g. placeKind.amenity.cafe
type PlaceCategoryKey = {
	[Tag in CategoryTag]: `placeKind.${Tag}.${(typeof PLACE_CATEGORY_VALUES)[Tag][number]}`;
}[CategoryTag];

const CATEGORY_KEYS = new Set<string>(
	CATEGORY_TAGS.flatMap((tag) =>
		PLACE_CATEGORY_VALUES[tag].map((value) => `placeKind.${tag}.${value}`),
	),
);

const isCategoryKey = (key: string): key is PlaceCategoryKey =>
	CATEGORY_KEYS.has(key);

export const placeCategoryKey = (
	place: PlaceKindTags,
): PlaceCategoryKey | undefined => {
	for (const tag of CATEGORY_TAGS) {
		const value = place[`osm:${tag}`];
		const key = `placeKind.${tag}.${value}`;
		if (value && isCategoryKey(key)) return key;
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
	// Built for wheelchairs: more than yes, same chip
	designated: "wheelchair",
	limited: "wheelchairLimited",
	no: "noWheelchair",
};

// Besides yes, mappers name where the seats are; any of those is seating
// outside. Not "anything but no": a stray value (a URL, once) says nothing.
const OUTDOOR_SEATING: Record<string, PlaceFeature> = {
	yes: "outdoorSeating",
	only: "outdoorSeating",
	terrace: "outdoorSeating",
	sidewalk: "outdoorSeating",
	patio: "outdoorSeating",
	garden: "outdoorSeating",
	pedestrian_zone: "outdoorSeating",
	street: "outdoorSeating",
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
		...lookup(OUTDOOR_SEATING, place["osm:outdoor_seating"]),
		...lookup(TAKEAWAY, place["osm:takeaway"]),
		...(delivery === "yes" || delivery === "only"
			? (["delivery"] as const)
			: []),
		...lookup(INTERNET, place["osm:internet_access"]),
	];
};
