import { untrack } from "svelte";

import { getCountryName, savedAreaNames } from "#lib/countryNames.js";
import type { SavedArea } from "#lib/savedItems.js";

// The names of the saved areas on /user/saved and /user/activity, looked up
// again when the list or the language changes. The old names stay until the
// new ones are in, so a switch to a language already loaded does not flash
// English; the answer of a lookup that a newer one has replaced is dropped.
// Call it while the page is set up: the lookup runs in an $effect.
export const createSavedAreaNames = (
	areas: () => SavedArea[],
	locale: () => string,
) => {
	let names = $state.raw(new Map<SavedArea["id"], string>());
	$effect(() => {
		let current = true;
		savedAreaNames(areas(), locale()).then((next) => {
			if (current) names = next;
		});
		return () => {
			current = false;
		};
	});
	return {
		get current() {
			return names;
		},
	};
};

// The name of one country in the app language, looked up again when the
// code, the OSM name or the language changes. A new country starts from its
// OSM name; a language switch keeps the old name until the new one is in, so
// it does not flash back to English; the answer of a lookup that a newer one
// has replaced is dropped. $effect.pre, so a new country shows its own name
// from its first render, not the name of the one before.
// Call it while the component is set up: the lookup runs in an $effect.
// The values come by name, as three strings in a row are easy to swap.
export const createCountryName = ({
	code,
	osmName,
	locale,
}: {
	code: () => string;
	osmName: () => string;
	locale: () => string;
}) => {
	let name = $state(untrack(osmName));
	// The country the name belongs to (not state: only the effect reads it)
	let nameFor = untrack(code);
	$effect.pre(() => {
		const country = code();
		const fallback = osmName();
		if (country !== nameFor) {
			nameFor = country;
			name = fallback;
		}
		let current = true;
		getCountryName(country, locale(), fallback).then((next) => {
			if (current) name = next;
		});
		return () => {
			current = false;
		};
	});
	return {
		get current() {
			return name;
		},
	};
};
