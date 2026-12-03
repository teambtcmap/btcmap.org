import { getContext, setContext } from "svelte";

import type { AreaPageProps } from "#lib/types.js";

// The country layout shares the country name in the app language, so the
// header and the sections show the name of the breadcrumb. Community pages
// share nothing: their name is the one from OSM.
const AREA_NAME = Symbol("area-name");

export const setAreaName = (name: () => string) => setContext(AREA_NAME, name);

// Call it while the component is created. The getter it returns is reactive
// where it is called: in the markup, in $derived and in $effect.
export const getAreaName = (data: () => AreaPageProps) => {
	const shared = getContext<(() => string) | undefined>(AREA_NAME);
	return () => shared?.() ?? data().name;
};
