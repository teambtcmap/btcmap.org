import { savedAreaNames } from "#lib/countryNames.js";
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
