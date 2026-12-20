import { error, isHttpError } from "@sveltejs/kit";

import { API_BASE } from "#lib/api-base.js";
import { buildFieldsParam } from "#lib/api-fields.js";
import { merchantCountry } from "#lib/merchantCountry.js";
import {
	NEARBY_FIELDS,
	NEARBY_RADIUS_KM,
	nearbyPlaces,
} from "#lib/nearbyPlaces.js";
import { completePlaceUrl } from "#lib/placeDetails.js";
import { placeImagesFrom } from "#lib/placePhotos.js";
import { buildRadiusSearchUrl, filterValidPlaces } from "#lib/radiusSearch.js";
import {
	buildOsmTags,
	getBoosted,
	getContactFields,
	getPaymentMethod,
	mapPayment,
} from "#lib/transforms/place.js";
import type {
	Issue,
	MerchantActivityEvent,
	MerchantArea,
	MerchantComment,
	MerchantPageData,
	Place,
} from "#lib/types.js";
import { isValidPlaceId } from "#lib/utils.js";

import type { PageServerLoad } from "./$types";
import type { PlaceArea } from "$types/btcmap-api/PlaceArea";
import type { SearchedPlace } from "$types/btcmap-api/SearchedPlace";

async function fetchJson<T>(
	fetch: typeof globalThis.fetch,
	url: string,
): Promise<T | null> {
	try {
		const res = await fetch(url);
		if (!res.ok) return null;
		return await res.json();
	} catch {
		return null;
	}
}

export const load: PageServerLoad<MerchantPageData> = async ({
	params,
	fetch,
}) => {
	const { id } = params;

	// Validate id parameter format (numeric or OSM-style type:id)
	if (!isValidPlaceId(id)) {
		error(404, "Merchant Not Found");
	}

	try {
		// Fetch complete data from v4 Places API (supports both numeric Place IDs and OSM-style IDs)
		// include_deleted=true is required so deleted places return full field data instead of id-only
		const placeResponse = await fetch(
			completePlaceUrl(id, { includeDeleted: true }),
		);

		if (!placeResponse.ok) {
			if (placeResponse.status === 404 || placeResponse.status === 410) {
				throw error(404, "Merchant Not Found");
			}
			throw error(502, "Upstream API error");
		}

		const placeData: Place = await placeResponse.json();

		if (!placeData) {
			throw error(404, "Merchant Not Found");
		}

		const lat = placeData.lat;
		const lon = placeData.lon;

		const encodedId = encodeURIComponent(id);

		// Fetch comments, community and country areas, nearby places, activity,
		// photos and v2 element in parallel — failures return empty arrays / null
		const [
			comments,
			areas,
			countryAreas,
			nearbyRows,
			activity,
			photos,
			elementV2,
		] = await Promise.all([
			fetchJson<MerchantComment[]>(
				fetch,
				`${API_BASE}/v4/places/${encodedId}/comments`,
			).then((data) => data ?? []),
			fetchJson<MerchantArea[]>(
				fetch,
				`${API_BASE}/v4/places/${encodedId}/areas?type=community`,
			).then((data) => data ?? []),
			// The country the place sits in: its ISO code orders the structured
			// data's street address (few places carry an addr:country tag of
			// their own), and Details links to its country page
			fetchJson<PlaceArea[]>(
				fetch,
				`${API_BASE}/v4/places/${encodedId}/areas?type=country`,
			).then((data) => data ?? []),
			fetchJson<SearchedPlace[]>(
				fetch,
				buildRadiusSearchUrl(
					{ lat, lon },
					NEARBY_RADIUS_KM,
					buildFieldsParam(NEARBY_FIELDS),
				),
				// null when the search failed: a removed place then can't claim
				// that nothing nearby accepts bitcoin
			).then((data) => (Array.isArray(data) ? filterValidPlaces(data) : null)),
			fetchJson<MerchantActivityEvent[]>(
				fetch,
				`${API_BASE}/v4/places/${encodedId}/activity`,
			).then((data) => data ?? []),
			// The page renders the photos with its HTML, so the lead photo
			// loads with it, not after hydration (docs/key-routes.md). null
			// when the call failed: PlacePhotos then asks again in the browser
			fetchJson<unknown>(
				fetch,
				`${API_BASE}/v4/places/${placeData.id}/images?type=user`,
			).then((data) => (data === null ? null : placeImagesFrom(data))),
			placeData.osm_id
				? fetchJson<{ tags?: { issues?: Issue[] } }>(
						fetch,
						`${API_BASE}/v2/elements/${encodeURIComponent(placeData.osm_id)}`,
					)
				: Promise.resolve(null),
		]);

		// Process all merchant data server-side
		const icon = placeData.icon || "question_mark";
		const address = placeData.address;
		const hours = placeData.opening_hours;

		const payment = mapPayment(placeData);
		const boosted = getBoosted(placeData);
		const contact = getContactFields(placeData);
		const { phone, website, email, twitter, instagram, facebook } = contact;

		const thirdParty = placeData.required_app_url ? true : undefined;

		const paymentMethod = getPaymentMethod(placeData);

		// Build osmTags from Place data for the OSM tag modal
		const osmTags = buildOsmTags(placeData, contact);

		// v4 /v4/places doesn't expose per-place issues yet; pull them from the
		// v2 element response. Returned as a separate field (not inside osmTags)
		// because osmTags is also passed to the Show Tags modal, which iterates
		// it as string key/value pairs.
		const issues = elementV2?.tags?.issues ?? [];

		return {
			id: placeData.id.toString(),
			name: placeData.name,
			localizedName: placeData.localized_name,
			lat,
			lon,
			comments,
			areas,
			countryCode: countryAreas[0]?.alias,
			country: merchantCountry(countryAreas),
			nearby: nearbyPlaces(placeData, nearbyRows ?? []),
			nearbyFailed: nearbyRows === null,
			activity,
			photos,
			// Additional processed fields
			icon,
			address,
			description: placeData.description,
			hours,
			payment,
			boosted,
			phone,
			website,
			email,
			twitter,
			instagram,
			facebook,
			thirdParty,
			paymentMethod,
			// OSM data for edit links and tag functionality
			osmTags,
			issues,
			// Place data for BoostButton and other components
			placeData,
			osmViewUrl: placeData.osm_url ?? "",
			osmEditUrl: placeData.osm_edit_url,
		};
	} catch (err) {
		console.error(err);
		if (isHttpError(err)) throw err;
		error(502, "Upstream API error");
	}
};
