import type {
	AreaSection,
	AreaSectionConfig,
	AreaSectionEvent,
} from "#lib/areaSectionLoad.js";
import { loadAreaSection } from "#lib/areaSectionLoad.js";
import { validateContinents } from "#lib/utils.js";

export const communityAreaConfig: AreaSectionConfig = {
	notFoundMessage: "Community Not Found",
	// Allow non-Latin aliases while still rejecting malformed path-like values.
	isValidArea: (area) => !area.includes("/"),
	// The tags the section pages render from — previously enforced client-side
	// via the $areas-lookup filter.
	hasRequiredTags: (tags) =>
		tags.type === "community" &&
		!!tags.geo_json &&
		!!tags.name &&
		!!tags["icon:square"] &&
		!!tags.continent,
};

// The tags a country page needs besides its outline. A place's country area
// comes without the outline, so the place page checks these alone before it
// links the country (#1784)
export const hasCountryPageTags = (tags: Record<string, unknown>): boolean =>
	tags.type === "country" &&
	typeof tags.name === "string" &&
	!!tags.name &&
	!!tags.url_alias &&
	validateContinents(tags.continent);

export const countryAreaConfig: AreaSectionConfig = {
	notFoundMessage: "Country Not Found",
	// Alphanumeric, underscores, and hyphens only.
	isValidArea: (area) => /^[\w-]+$/.test(area),
	// The tags the section pages render from — previously enforced client-side
	// via the $areas-lookup filter. (The old lookup's two-letter-id
	// disambiguation is obsolete: the v3 slug fetch resolves directly.)
	hasRequiredTags: (tags) => hasCountryPageTags(tags) && !!tags.geo_json,
};

// The literal section loaders (one per type × section) differ only in
// type and section — these two helpers keep them one-liners. Community
// additionally lifts verifiedDate/iconSquare out of tags (both optional on
// AreaPageProps).
export const loadCommunityArea = async (
	event: AreaSectionEvent,
	section: AreaSection,
) => {
	const { data, tags } = await loadAreaSection(
		event,
		communityAreaConfig,
		section,
	);
	return {
		...data,
		verifiedDate: tags["verified:date"],
		iconSquare: tags["icon:square"],
	};
};

export const loadCountryArea = async (
	event: AreaSectionEvent,
	section: AreaSection,
) => {
	const { data } = await loadAreaSection(event, countryAreaConfig, section);
	return data;
};
