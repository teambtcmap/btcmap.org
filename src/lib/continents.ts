// The continents of the /countries and /communities pages, in display order:
// the URL section (also the communities' own tag value), the key of the name,
// and the value the countries are tagged with
export const CONTINENTS = {
	africa: { i18nKey: "countries.africa", osm: "Africa" },
	asia: { i18nKey: "countries.asia", osm: "Asia" },
	europe: { i18nKey: "countries.europe", osm: "Europe" },
	"north-america": { i18nKey: "countries.northAmerica", osm: "North America" },
	oceania: { i18nKey: "countries.oceania", osm: "Oceania" },
	"south-america": { i18nKey: "countries.southAmerica", osm: "South America" },
} as const;

export type ContinentSection = keyof typeof CONTINENTS;

export const CONTINENT_SECTIONS = Object.keys(CONTINENTS) as ContinentSection[];

export const isContinentSection = (value: string): value is ContinentSection =>
	Object.hasOwn(CONTINENTS, value);
