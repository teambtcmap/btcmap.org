import type { Place } from "#lib/types.js";

// A place's name in the app language where OSM has one (name:de, …), else
// its name. Call it where the language is read ($derived over $locale), so
// the name follows a switch.
export const nameInLanguage = (
	name: Place["name"],
	localized: Place["localized_name"],
	lang: string,
): Place["name"] => localized?.[lang] || name;
