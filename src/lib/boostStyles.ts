// The colours every Boost button wears, so a contrast fix reaches them all
// (#1840): an outline where a boost is running and the button extends it,
// the amber fill (5.0:1 with white text) otherwise.
export const boostButtonClasses = (boosted: boolean): string =>
	boosted
		? "border border-amber-300 text-amber-800 hover:bg-amber-100 dark:border-amber-600/40 dark:text-amber-300 dark:hover:bg-amber-900/30"
		: "bg-amber-700 text-white hover:bg-amber-800";
