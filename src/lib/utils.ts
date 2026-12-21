import rewind from "@mapbox/geojson-rewind";
import type { Chart } from "chart.js";
import { geoBounds, geoContains } from "d3-geo";
import { differenceInCalendarDays } from "date-fns/differenceInCalendarDays";
import { differenceInMonths } from "date-fns/differenceInMonths";
import { isAfter } from "date-fns/isAfter";
import { isThisYear } from "date-fns/isThisYear";
import { isToday } from "date-fns/isToday";
import { parseISO } from "date-fns/parseISO";
import { subDays } from "date-fns/subDays";
import type { Readable } from "svelte/store";
import { get } from "svelte/store";
import { toast } from "svelte-sonner";

import { API_BASE } from "#lib/api-base.js";
import api from "#lib/axios.js";
import { MERCHANT_LIST_MAX_ITEMS } from "#lib/constants.js";
import type { _ } from "#lib/i18n/index.js";
import { completePlaceUrl, getPlaceDetails } from "#lib/placeDetails.js";
import { areas } from "#lib/store.js";
import { areasSync } from "#lib/sync/areas.js";
import { theme } from "#lib/theme.js";
import type { Area, Continents, Grade, IssueIcon, Place } from "#lib/types.js";

// Validates place ID format (numeric or OSM-style type:id like "node:123456")
export const isValidPlaceId = (id: string): boolean =>
	/^(\d+|(?:node|way|relation):\d+)$/.test(id);

const SAFE_URL_PROTOCOLS = ["https:", "http:", "mailto:", "tel:"];

// Sanitizes URLs to prevent XSS by allowing only safe protocols
// Normalizes scheme-less URLs (e.g., 'example.com' → 'https://example.com')
export const sanitizeUrl = (url: string | undefined): string | undefined => {
	if (!url) return undefined;
	try {
		// Detect if URL has any scheme (mailto:, tel:, https:, etc.)
		// Only prepend https:// when no scheme is present
		const hasScheme = /^[A-Za-z][A-Za-z0-9+.-]*:/.test(url);
		const urlToParse = hasScheme ? url : `https://${url}`;
		const parsed = new URL(urlToParse);
		if (SAFE_URL_PROTOCOLS.includes(parsed.protocol.toLowerCase())) {
			return urlToParse;
		}
	} catch {
		// Invalid URL
	}
	return undefined;
};

// Formats the nearby count for the badge pill: '' when 0, '>250' above the list cap, 'N' otherwise
export const formatNearbyPillCount = (count: number): string => {
	if (count <= 0) return "";
	if (count > MERCHANT_LIST_MAX_ITEMS) return `>${MERCHANT_LIST_MAX_ITEMS}`;
	return String(count);
};

// Yields to main thread to prevent UI freezes during heavy operations (browser-only)
export function yieldToMain(): Promise<void> {
	// SSR guard - window not available during server rendering
	if (typeof window === "undefined") return Promise.resolve();

	return new Promise((resolve) => {
		// Use scheduler.yield() if available (Chrome 115+), otherwise setTimeout
		if (
			"scheduler" in window &&
			"yield" in
				(window as { scheduler?: { yield?: () => Promise<void> } }).scheduler!
		) {
			(window as { scheduler: { yield: () => Promise<void> } }).scheduler
				.yield()
				.then(resolve);
		} else {
			setTimeout(resolve, 0);
		}
	});
}

export const errToast = (m: string) => {
	toast.error(m);
};

export const warningToast = (m: string) => {
	toast.warning(m, { duration: 10000 });
};

// A button on a toast, e.g. "Undo"
export type ToastAction = { label: string; onClick: () => void };

// An action keeps the toast up long enough to reach it
export const successToast = (m: string, action?: ToastAction) => {
	toast.success(m, action ? { action, duration: 8000 } : undefined);
};

export function getRandomColor() {
	const letters = "0123456789ABCDEF";
	let color = "#";
	for (let i = 0; i < 6; i++) {
		color += letters[Math.floor(Math.random() * 16)];
	}
	return color;
}

export const updateChartThemes = (
	charts: (Chart<"line" | "bar", number[] | undefined, string> | undefined)[],
) => {
	const isDark = get(theme) === "dark";
	const gridColor = isDark ? "rgba(255, 255, 255, 0.15)" : "rgba(0, 0, 0, 0.1)";

	charts.forEach((chart) => {
		// Skip undefined charts (SSR) or charts without scales
		if (!chart?.options?.scales?.x?.grid || !chart?.options?.scales?.y?.grid) {
			return;
		}

		chart.options.scales.x.grid.color = gridColor;
		chart.options.scales.y.grid.color = gridColor;
		chart.update();
	});
};

export const formatElementID = (id: string) => {
	const elementIdSplit = id.split(":");
	const elementIdFormatted =
		elementIdSplit[0].charAt(0).toUpperCase() +
		elementIdSplit[0].slice(1, elementIdSplit[0].length) +
		" " +
		elementIdSplit[1];

	return elementIdFormatted;
};

// The share of up-to-date places each grade needs, best first. getGrade
// and the grade table both read it.
const GRADE_RANGES: { grade: Grade; from: number; to: number }[] = [
	{ grade: 5, from: 95, to: 100 },
	{ grade: 4, from: 75, to: 95 },
	{ grade: 3, from: 50, to: 75 },
	{ grade: 2, from: 25, to: 50 },
	{ grade: 1, from: 0, to: 25 },
];

export const getGrade = (upToDatePercent: number): Grade =>
	GRADE_RANGES.find(({ from }) => upToDatePercent >= from)?.grade ?? 1;

// A grade as five stars, the full ones first: the grade table and
// GradeDisplay show it so
export const gradeStars = (grade: number): string =>
	"★".repeat(grade) + "☆".repeat(5 - grade);

// The translate function, as the $_ store gives it out
type Translate = typeof _ extends Readable<infer T> ? T : never;

// The grade table of the info buttons next to the stars (both leaderboards,
// the area pages), as HTML for tippy, in the language of `t`. A grade shows
// as stars, with the label GradeDisplay gives its stars. The range keeps a
// gap to the stars whatever the width of the translated header above it.
export const gradeTable = (t: Translate): string => `<table>
<thead>
    <tr>
        <th class='mr-1 inline-block'>${escapeHtml(t("gradeTable.upToDate"))}</th>
        <th>${escapeHtml(t("areaLeaderboard.grade"))}</th>
    </tr>
</thead>
<tbody>
${GRADE_RANGES.map(
	({ grade, from, to }) => `    <tr>
        <td class='pr-3'>${from}-${to}%</td>
        <td><span role="img" aria-label="${escapeHtml(t("gradeDisplay.ariaLabel", { values: { grade } }))}">${gradeStars(grade)}</span></td>
    </tr>`,
).join("\n")}
</tbody>
</table>`;

export const getIssueIcon = (issue_code: string): IssueIcon => {
	if (issue_code.startsWith("invalid_tag_value")) {
		return "fa-calendar-days";
	}
	if (issue_code.startsWith("misspelled_tag_name")) {
		return "fa-spell-check";
	}
	if (issue_code === "missing_icon") {
		return "fa-icons";
	}
	if (issue_code === "not_verified") {
		return "fa-clipboard-question";
	}
	if (issue_code === "outdated" || issue_code === "out_of_date") {
		return "fa-hourglass-end";
	}
	if (issue_code === "outdated_soon" || issue_code === "out_of_date_soon") {
		return "fa-hourglass-half";
	}
	return "fa-list-check";
};

export const getIssueHelpLink = (issue_code: string) => {
	if (
		issue_code === "outdated" ||
		issue_code === "out_of_date" ||
		issue_code === "outdated_soon" ||
		issue_code === "out_of_date_soon" ||
		issue_code === "not_verified"
	) {
		return "https://wiki.btcmap.org/Verifying-Existing-Merchants";
	}
	if (issue_code.startsWith("invalid_tag_value")) {
		return "https://wiki.btcmap.org/Tagging-Merchants#tagging-guidance";
	}
	if (issue_code.startsWith("misspelled_tag_name")) {
		return "https://wiki.btcmap.org/Tagging-Merchants#tagging-guidance";
	}
	return undefined;
};

export const isEven = (number: number) => {
	return number % 2 === 0;
};

export function debounce(func: (e?: any) => void, timeout = 500) {
	let timer: ReturnType<typeof setTimeout>;
	// @ts-expect-error: introducing typecheck, this was failing, so ingoring for now
	const debouncedFn = (...args) => {
		clearTimeout(timer);
		timer = setTimeout(() => {
			// @ts-expect-error: introducing typecheck, this was failing, so ingoring for now
			func.apply(this, args);
		}, timeout);
	};
	// Add cleanup method to cancel pending execution
	debouncedFn.cancel = () => {
		clearTimeout(timer);
	};
	return debouncedFn;
}

export const validateContinents = (
	continent: unknown,
): continent is Continents =>
	typeof continent === "string" &&
	[
		"africa",
		"asia",
		"europe",
		"north-america",
		"oceania",
		"south-america",
		"Africa",
		"Asia",
		"Europe",
		"North America",
		"Oceania",
		"South America",
	].includes(continent);

// Rejects when the clipboard refuses the link, or there is none
export const shareMerchant = async (
	merchantId: number | string,
): Promise<void> => {
	if (typeof navigator === "undefined" || !navigator.clipboard)
		throw new Error("no clipboard");
	await navigator.clipboard.writeText(
		`https://btcmap.org/merchant/${merchantId}`,
	);
};

export const isBoosted = (place: Place | null | undefined): boolean =>
	!!(place?.boosted_until && Date.parse(place.boosted_until) > Date.now());

/**
 * Normalizes social media URLs by ensuring they start with https://
 * If the URL doesn't start with http, prepends the platform's base URL
 */
const normalizeSocialUrl = (url: string, platform: string): string => {
	if (url.startsWith("http")) {
		return url;
	}
	const platformUrls: Record<string, string> = {
		instagram: "https://instagram.com/",
		twitter: "https://twitter.com/",
		facebook: "https://facebook.com/",
	};
	return platformUrls[platform] + url;
};

// Cached [west, south, east, north] bboxes keyed by the geo_json object so the
// hot path below can skip the expensive rewind + geoContains when the point is
// clearly outside. Mirrors the ±0.1° bbox prefilter in btcmap-api
// (src/service/area.rs), adapted to exact bounds.
const geoJsonBboxCache = new WeakMap<
	object,
	[number, number, number, number]
>();

function getBbox(
	geoJson: object,
): [number, number, number, number] | undefined {
	const cached = geoJsonBboxCache.get(geoJson);
	if (cached) return cached;
	try {
		// d3-geo's geoBounds returns [[west, south], [east, north]].
		const [[w, s], [e, n]] = geoBounds(
			geoJson as Parameters<typeof geoBounds>[0],
		);
		const bbox: [number, number, number, number] = [w, s, e, n];
		geoJsonBboxCache.set(geoJson, bbox);
		return bbox;
	} catch {
		return undefined;
	}
}

// Filters areas to communities whose polygon contains the given coordinate.
// Pure/synchronous — caller passes in already-synced $areas. Does NOT call areasSync().
export function getCommunitiesAtCoordinates(
	lat: number,
	lon: number,
	allAreas: Area[],
): Area[] {
	return allAreas.filter((area) => {
		// Some area records can come back without a tags object; guard before access
		if (area.tags?.type !== "community") return false;
		if (!area.tags.geo_json) return false;
		const bbox = getBbox(area.tags.geo_json);
		if (bbox) {
			const [w, s, e, n] = bbox;
			// Handle antimeridian-wrapping bboxes (e.g. Fiji, far-east Russia):
			// when w > e the valid longitude range is [w, 180] ∪ [-180, e].
			const outsideLon = w <= e ? lon < w || lon > e : lon < w && lon > e;
			if (outsideLon || lat < s || lat > n) return false;
		}
		try {
			const rewoundPoly = rewind(area.tags.geo_json, true);
			return geoContains(rewoundPoly, [lon, lat]);
		} catch {
			return false;
		}
	});
}

export const isValidLatitude = (n: number): boolean =>
	Number.isFinite(n) && n >= -90 && n <= 90;

export const isValidLongitude = (n: number): boolean =>
	Number.isFinite(n) && n >= -180 && n <= 180;

export async function getAreaIdsByCoordinates(
	lat: number,
	long: number,
): Promise<string[]> {
	console.debug("Checking areas with coordinates:", { lat, long });
	await areasSync(); // Get latest areas
	const allAreas = get(areas);
	console.debug("Total areas to check:", allAreas.length);

	return allAreas
		.filter((area) => {
			if (!area.tags.geo_json) {
				console.warn("Area missing geo_json:", area.id);
				return false;
			}
			const rewoundPoly = rewind(area.tags.geo_json, true);
			const contains = geoContains(rewoundPoly, [long, lat]);
			if (contains) {
				console.debug("Found matching area:", area.id);
			}
			return contains;
		})
		.map((area) => area.id);
}

// Tip values from the v4 activity API arrive with the `lightning:` URI scheme
// already attached (e.g. "lightning:alice@getalby.com"). Tip.svelte prepends
// its own `lightning:`, so strip the incoming scheme first to avoid a doubled
// `lightning:lightning:` href that no wallet can resolve. Also consume any
// whitespace after the scheme so the normalized address is never space-padded.
export const stripLightningScheme = (value: string): string =>
	value.trim().replace(/^lightning:\s*/i, "");

// A lightning address is `localpart@domain.tld`. Guard against malformed
// values that leak from missing upstream data — most notably
// "undefined@zbd.gg", where a missing username serialised to the literal
// string "undefined" — so a dead Tip button is never rendered.
export const isValidLightningTip = (value: string | undefined): boolean => {
	if (!value) return false;
	const address = stripLightningScheme(value);
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return false;
	const localPart = address.split("@")[0].toLowerCase();
	return localPart !== "undefined" && localPart !== "null";
};

// The Lightning address of the first lightning: link in a profile
// description. It ends at a ) or at whitespace, so neither a bare address
// nor a link that is never closed takes the text after it along.
export const lightningAddress = (description: string) =>
	description.match(/lightning:([^)\s]+)/)?.[1] ?? null;

// A profile description without its tip links, as taggers write them:
// [⚡](lightning:…), [⚡️ Tips](lightning:…), with a space or a line break
// before the (, no parentheses (a space at most before the address), or
// never closed. The Tip button stands in for them, and in the rendered
// description they would be a bare ⚡, as DOMPurify drops lightning: hrefs.
export const withoutLightningTipLinks = (description: string) =>
	description.replace(
		/\[[^[\]]*⚡[^[\]]*\](?:\s*\(|[ \t]*)lightning:[^)\s]+\)?/g,
		"",
	);

// Escapes HTML special characters to prevent XSS in text content
// Use this for plain text inserted into innerHTML contexts (e.g., Leaflet tooltips)
export function escapeHtml(text: string): string {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

const RECENT_DATE_THRESHOLD_DAYS = 30;

const isValidDate = (date: Date): boolean => !Number.isNaN(date.getTime());

export const parseDateSafely = (isoString: string): Date | null => {
	try {
		const date = parseISO(isoString);
		return isValidDate(date) ? date : null;
	} catch {
		return null;
	}
};

const isRecentDate = (
	date: Date,
	thresholdDays: number = RECENT_DATE_THRESHOLD_DAYS,
): boolean => {
	return isAfter(date, subDays(new Date(), thresholdDays));
};

// Intl throws on a malformed tag and quietly uses the system language for an
// unknown one. Fall back to English for both.
const supportedLocale = (locale: string): string => {
	try {
		return Intl.DateTimeFormat.supportedLocalesOf(locale).length > 0
			? locale
			: "en";
	} catch {
		return "en";
	}
};

// `en` alone writes "June 15"; the app has always shown "15 June".
const dateLocale = (locale: string): string =>
	locale === "en" ? "en-GB" : locale;

export const formatVerifiedHuman = (
	isoDateString?: string,
	locale?: string | null,
	// Inside "Verified {date}": "today" stays lowercase
	{ inSentence = false }: { inSentence?: boolean } = {},
): string => {
	if (!isoDateString) return "";

	const parsedDate = parseDateSafely(isoDateString);
	if (!parsedDate) return isoDateString;

	const appLocale = supportedLocale(locale ?? "en");

	// Today → "Today" / "Heute", capitalised as the label it is shown as
	if (isToday(parsedDate)) {
		const today = new Intl.RelativeTimeFormat(appLocale, {
			numeric: "auto",
		}).format(0, "day");
		if (inSentence) return today;
		return today.charAt(0).toLocaleUpperCase(appLocale) + today.slice(1);
	}

	// Recent dates (≤30 days) → "3 days ago" / "vor 3 Tagen"
	if (isRecentDate(parsedDate)) {
		// Calendar days, like the "Today" check above: `verified_at` is often a
		// plain date, so hours would claim more precision than the data has
		return new Intl.RelativeTimeFormat(appLocale, { numeric: "always" }).format(
			-differenceInCalendarDays(new Date(), parsedDate),
			"day",
		);
	}

	// Same year → "15 October" / "15. Oktober"
	if (isThisYear(parsedDate)) {
		return new Intl.DateTimeFormat(dateLocale(appLocale), {
			day: "numeric",
			month: "long",
		}).format(parsedDate);
	}

	// Different year → "15 October 2023" / "15. Oktober 2023"
	return new Intl.DateTimeFormat(dateLocale(appLocale), {
		day: "numeric",
		month: "long",
		year: "numeric",
	}).format(parsedDate);
};

// How long ago a place was verified, for the map drawer's stale verification
// (#1793): "22 months ago" says how out of date it is at a glance, where a
// date makes the reader count. The last 30 days read as formatVerifiedHuman
// has them; then months, and years from two on.
export const formatVerifiedAge = (
	isoDateString?: string,
	locale?: string | null,
): string => {
	if (!isoDateString) return "";

	const parsedDate = parseDateSafely(isoDateString);
	if (!parsedDate) return isoDateString;

	if (isToday(parsedDate) || isRecentDate(parsedDate)) {
		return formatVerifiedHuman(isoDateString, locale, { inSentence: true });
	}

	const relative = new Intl.RelativeTimeFormat(
		supportedLocale(locale ?? "en"),
		{ numeric: "always" },
	);
	const months = Math.max(1, differenceInMonths(new Date(), parsedDate));
	return months < 24
		? relative.format(-months, "month")
		: relative.format(-Math.floor(months / 12), "year");
};

// An absolute date for text that outlives the visit, such as meta tags:
// "23 August 2026" / "23. August 2026". `new Date` reads a date-only string
// as UTC midnight and the format reads it back in UTC, so `verified_at`
// keeps its day on the server and in every reader's time zone.
export const formatLongDate = (
	isoDateString: string | undefined,
	locale: string | null | undefined,
): string | undefined => {
	if (!isoDateString) return undefined;
	const date = new Date(isoDateString);
	if (Number.isNaN(date.getTime())) return undefined;

	return new Intl.DateTimeFormat(dateLocale(supportedLocale(locale ?? "en")), {
		day: "numeric",
		month: "long",
		year: "numeric",
		timeZone: "UTC",
	}).format(date);
};

// Cache for enhanced place data — keyed separately from the raw details
// cache in #lib/placeDetails because the entries here carry the normalized
// osm:contact:* social fallbacks
const enhancedPlacesCache = new Map<string, Place>();

// Fetches enhanced place data (name, address, etc.) for a specific place ID,
// with the osm:contact:* fields mapped onto the official social fields
export async function fetchEnhancedPlace(
	placeId: string,
): Promise<Place | null> {
	// Check cache first
	if (enhancedPlacesCache.has(placeId)) {
		return enhancedPlacesCache.get(placeId)!;
	}

	try {
		// Numeric ids go through the shared cached fetcher; OSM-style
		// "type:id" strings (which completePlaceUrl supports, and this
		// function accepted historically) fetch directly — the details
		// cache is keyed by numeric Place id.
		const basePlace = /^\d+$/.test(placeId)
			? await getPlaceDetails(Number(placeId))
			: (
					await api.get<Place>(completePlaceUrl(placeId), {
						timeout: 10000,
					})
				).data;
		const enhancedPlace: Place = { ...basePlace };

		// Map osm:contact fields to official fields as fallback
		if (!enhancedPlace.instagram && enhancedPlace["osm:contact:instagram"]) {
			enhancedPlace.instagram = normalizeSocialUrl(
				enhancedPlace["osm:contact:instagram"],
				"instagram",
			);
		}
		if (!enhancedPlace.twitter && enhancedPlace["osm:contact:twitter"]) {
			enhancedPlace.twitter = normalizeSocialUrl(
				enhancedPlace["osm:contact:twitter"],
				"twitter",
			);
		}
		if (!enhancedPlace.facebook && enhancedPlace["osm:contact:facebook"]) {
			enhancedPlace.facebook = normalizeSocialUrl(
				enhancedPlace["osm:contact:facebook"],
				"facebook",
			);
		}

		// v4 Places API provides all necessary contact information through osm:contact:* fields
		// No additional API calls needed

		// Cache the result
		enhancedPlacesCache.set(placeId, enhancedPlace);

		return enhancedPlace;
	} catch (error) {
		console.error(`Error fetching enhanced place data for ${placeId}:`, error);
		return null;
	}
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number): number {
	return deg * (Math.PI / 180);
}

export function calculateDistance(
	lat1: number,
	lon1: number,
	lat2: number,
	lon2: number,
): number {
	const dLat = toRad(lat2 - lat1);
	const dLon = toRad(lon2 - lon1);
	const lat1Rad = toRad(lat1);
	const lat2Rad = toRad(lat2);

	const a =
		Math.sin(dLat / 2) * Math.sin(dLat / 2) +
		Math.sin(dLon / 2) *
			Math.sin(dLon / 2) *
			Math.cos(lat1Rad) *
			Math.cos(lat2Rad);
	const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
	return EARTH_RADIUS_KM * c;
}

// Detects if coordinates are within United States bounding boxes (contiguous US,
// Alaska, Hawaii). Used as a proxy for imperial unit preference.
// Note: Other imperial-using countries (Liberia, Myanmar) and UK mixed usage
// are not handled — they will resolve to metric.
export function isInUnitedStates(lat: number, lon: number): boolean {
	const inContiguousUS = lat >= 24 && lat <= 49 && lon >= -125 && lon <= -66;
	const inAlaska = lat >= 54 && lat <= 71 && lon >= -179 && lon <= -129;
	const inHawaii = lat >= 18 && lat <= 23 && lon >= -161 && lon <= -154;
	return inContiguousUS || inAlaska || inHawaii;
}

export function formatDistance(km: number, useMetric: boolean): string {
	if (useMetric) {
		if (km < 1) {
			return `${Math.round(km * 1000)}m`;
		}
		if (km < 10) {
			return `${km.toFixed(1)}km`;
		}
		return `${Math.round(km)}km`;
	}

	const miles = km * 0.621371;
	if (miles < 0.1) {
		return `${Math.round(km * 3280.84)}ft`;
	}
	if (miles < 10) {
		return `${miles.toFixed(1)}mi`;
	}
	return `${Math.round(miles)}mi`;
}

// Builds a meta description string: prefers `description` when present,
// otherwise uses `fallback`. Normalizes whitespace and truncates at a
// word boundary with an ellipsis. Uses Intl.Segmenter so it also works
// for non-space-separated scripts (CJK, Thai), and operates on code
// points so surrogate pairs (emoji etc.) are never split.
export const buildMetaDescription = (
	description: string | null | undefined,
	fallback: string,
	max: number,
): string => {
	const source = description?.replace(/\s+/g, " ").trim() || fallback.trim();
	const codePoints = Array.from(source);
	if (codePoints.length <= max) return source;

	const cut = codePoints.slice(0, max - 1).join("");
	const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
	let lastBoundary = -1;
	for (const { index } of segmenter.segment(cut)) {
		if (index > 0) lastBoundary = index;
	}

	const threshold = (max - 1) * 0.7;
	const truncated =
		lastBoundary > threshold
			? cut.slice(0, lastBoundary).trimEnd()
			: cut.trimEnd();
	return `${truncated}…`;
};

// Builds an area icon URL via the v4 image endpoint, which resizes on the fly.
// `id` is the area id (url_alias or numeric); `icon` is the area's existing
// icon:square value, used only as a "does this area have an image?" gate so we
// fall back to the bitcoin logo instead of pointing at a 404.
export const areaIconSrc = (
	id: string | number | null | undefined,
	icon: string | null | undefined,
	size = 256,
): string => {
	// A numeric id of 0 is valid, so guard on null/undefined/empty string
	// rather than a plain falsy check (which would drop id 0).
	if (id === null || id === undefined || id === "" || !icon) {
		return "/images/bitcoin.svg";
	}
	return `${API_BASE}/v4/areas/${encodeURIComponent(String(id))}/image?type=square&w=${size}&h=${size}`;
};
