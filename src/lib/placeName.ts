import type { Place } from "#lib/types.js";

// A place's name in the app language where OSM has one (name:de, …), else
// its name. Call it where the language is read ($derived over $locale), so
// the name follows a switch.
export const nameInLanguage = (
	name: Place["name"],
	localized: Place["localized_name"],
	lang: string,
): Place["name"] => localized?.[lang] || name;

// The map's tab title: the name of the place its drawer shows, in the app
// language as on the place page, else the site's own (#1807)
export const mapTabTitle = (place: Place | null, lang: string): string => {
	const name = nameInLanguage(place?.name, place?.localized_name, lang);
	return name ? `${name} - BTC Map` : "BTC Map";
};
