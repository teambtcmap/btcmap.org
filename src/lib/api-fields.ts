import type { Place } from "./types";

export const PLACE_FIELDS = {
	CORE: [
		"id",
		"lat",
		"lon",
		"icon",
		"comments",
		"boosted_until",
	] as const satisfies (keyof Place)[],
	SYNC: ["deleted_at", "updated_at"] as const satisfies (keyof Place)[],
	POPUP: [
		"name",
		"localized_name",
		"address",
		"description",
		"phone",
		"website",
		"twitter",
		"facebook",
		"instagram",
		"email",
		"opening_hours",
		"created_at",
		"verified_at",
		"osm_id",
		"osm_url",
		"osm_edit_url",
		"osm:contact:instagram",
		"osm:contact:twitter",
		"osm:contact:facebook",
		"osm:contact:phone",
		"osm:contact:website",
		"osm:contact:email",
		"required_app_url",
		"osm:payment:onchain",
		"osm:payment:lightning",
		"osm:payment:lightning_contactless",
		"osm:payment:bitcoin",
		"osm:payment:uri",
		"osm:payment:coinos",
		"osm:payment:pouch",
		"osm:payment:lightning:companion_app_url",
		"osm:amenity",
		"osm:category",
		"osm:survey:date",
		"osm:check_date",
		"osm:check_date:currency:XBT",
		"osm:note",
	] as const satisfies (keyof Place)[],
} as const;

export const PLACE_FIELD_SETS = {
	// verified_at rides along on incremental updates so a changed place keeps
	// its date through a sync (no flicker) and the recency filter never needs a
	// full re-fetch to stay fresh — the baseline is loaded once, lazily, by
	// ensureVerifiedDates() when the filter is first engaged.
	MAP_SYNC: [
		...PLACE_FIELDS.CORE,
		...PLACE_FIELDS.SYNC,
		"verified_at",
		// Payment tags ride along (#1269): without them a MAP_SYNC update
		// replaces a place wholesale and would wipe the payment-tag
		// enrichment ensurePaymentMethods() merged in mid-session.
		"osm:payment:onchain",
		"osm:payment:lightning",
		"osm:payment:lightning_contactless",
	],
	COMPLETE_PLACE: [
		...PLACE_FIELDS.CORE,
		...PLACE_FIELDS.SYNC,
		...PLACE_FIELDS.POPUP,
		// The merchant page's PostalAddress in its structured data
		"osm:addr:street",
		"osm:addr:housenumber",
		"osm:addr:postcode",
		"osm:addr:city",
		"osm:addr:country",
		// The place page's category line and feature chips (#1778)
		"osm:shop",
		"osm:tourism",
		"osm:leisure",
		"osm:craft",
		"osm:office",
		"osm:diet:vegan",
		"osm:diet:vegetarian",
		"osm:wheelchair",
		"osm:outdoor_seating",
		"osm:takeaway",
		"osm:delivery",
		"osm:internet_access",
	],
	LIST_ITEM: [
		...PLACE_FIELDS.CORE,
		"name",
		"localized_name",
		"address",
		"verified_at",
		"photo_id",
		"osm:payment:onchain",
		"osm:payment:lightning",
		"osm:payment:lightning_contactless",
	] as const satisfies (keyof Place)[],
} as const;

export const buildFieldsParam = (fields: readonly string[]) => fields.join(",");
