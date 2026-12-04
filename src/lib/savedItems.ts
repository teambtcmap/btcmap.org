import { API_BASE } from "#lib/api-base.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import { getCountryName } from "#lib/countryNames.js";
import type { Session } from "#lib/session.js";
import { session } from "#lib/session.js";
import type { SavedPlace } from "#lib/types.js";

export type SavedItemType = "place" | "area";

// A saved area as GET /v4/areas/saved lists it
export type SavedArea = {
	id: number;
	name: string;
	type: string;
	url_alias: string;
	icon?: string;
	website_url?: string;
};

// Called straight on the btcmap API as the signed-in user (authedApi.ts) —
// it answers CORS preflights, so no server proxy is involved (#1348).
export const SAVED_ITEM_ENDPOINTS = {
	place: `${API_BASE}/v4/places/saved`,
	area: `${API_BASE}/v4/areas/saved`,
} as const;

export async function addSavedItem(
	type: SavedItemType,
	id: number,
	client: AuthedClient = authedClient(),
): Promise<number[]> {
	// The body is a bare integer: axios won't JSON-encode a primitive (it
	// would fall back to form-urlencoded), so stringify it and declare the
	// JSON content type explicitly — actix's Json<i64> accepts nothing else.
	const res = await client.post<number[]>(
		SAVED_ITEM_ENDPOINTS[type],
		JSON.stringify(id),
		{ headers: { "Content-Type": "application/json" } },
	);
	if (!Array.isArray(res.data)) {
		throw new Error(
			`POST ${SAVED_ITEM_ENDPOINTS[type]} returned an unexpected response`,
		);
	}
	return res.data;
}

export async function removeSavedItem(
	type: SavedItemType,
	id: number,
	client: AuthedClient = authedClient(),
): Promise<number[]> {
	const res = await client.delete<number[]>(
		`${SAVED_ITEM_ENDPOINTS[type]}/${id}`,
	);
	if (!Array.isArray(res.data)) {
		throw new Error(
			`DELETE ${SAVED_ITEM_ENDPOINTS[type]}/${id} returned an unexpected response`,
		);
	}
	return res.data;
}

// Replace one saved list with what the server answered (or roll back to
// what it was) — only while the account `client` went out as is still the
// signed-in one: a late answer must not land in another account's session.
export function setSavedList(
	type: SavedItemType,
	ids: number[],
	client: AuthedClient,
) {
	if (!client.stillCurrent()) return;
	if (type === "place") {
		session.setSavedPlaces(ids);
	} else {
		session.setSavedAreas(ids);
	}
}

export function getSavedList(s: Session | null, type: SavedItemType): number[] {
	if (!s) return [];
	return type === "place" ? s.savedPlaces : s.savedAreas;
}

export function toggleSavedLocal(
	type: SavedItemType,
	id: number,
): number[] | null {
	return type === "place"
		? session.toggleSavedPlace(id)
		: session.toggleSavedArea(id);
}

export type HydrateResult = {
	place: boolean;
	area: boolean;
};

// The user's saved places or areas as the API lists them. Throws on an
// unexpected response.
async function fetchSavedList<T extends { id: number }>(
	type: SavedItemType,
	client: AuthedClient = authedClient(),
): Promise<T[]> {
	const res = await client.get<T[]>(SAVED_ITEM_ENDPOINTS[type]);
	if (!Array.isArray(res.data)) {
		throw new Error(
			`GET ${SAVED_ITEM_ENDPOINTS[type]} returned an unexpected response`,
		);
	}
	return res.data;
}

// Both saved lists as whole objects, for the pages that show them. Settled
// separately, so one failing endpoint doesn't block the other.
export const fetchSavedLists = (client: AuthedClient = authedClient()) =>
	Promise.allSettled([
		fetchSavedList<SavedPlace>("place", client),
		fetchSavedList<SavedArea>("area", client),
	]);

// The names the saved areas are shown with, by id: a country in the app
// language, as on its own page; any other area as the API names it. An empty
// name stays empty, so each page keeps its own fallback.
export async function savedAreaNames(
	areas: SavedArea[],
	locale: string,
): Promise<Map<number, string>> {
	return new Map(
		await Promise.all(
			areas.map(
				async (area) =>
					[
						area.id,
						area.type === "country"
							? await getCountryName(area.url_alias, locale, area.name)
							: area.name,
					] as const,
			),
		),
	);
}

// Fetches the server-side saved-places and saved-areas lists and populates
// the session store. Uses allSettled so one failing endpoint doesn't block
// the other; returns per-type success so callers can avoid overwriting
// server state with a stale local list when hydration failed. A list that
// lands after a logout or another login is dropped, not written into the
// new session.
export async function hydrateSavedFromServer(
	client: AuthedClient = authedClient(),
): Promise<HydrateResult> {
	const [placesRes, areasRes] = await fetchSavedLists(client);
	const current = client.stillCurrent();
	const placeOk = placesRes.status === "fulfilled";
	const areaOk = areasRes.status === "fulfilled";
	if (placeOk && current) {
		session.setSavedPlaces(placesRes.value.map((p) => p.id));
	}
	if (areaOk && current) {
		session.setSavedAreas(areasRes.value.map((a) => a.id));
	}
	return { place: placeOk, area: areaOk };
}
