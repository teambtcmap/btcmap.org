import type { GeoJSON, Geometry, MultiPolygon, Polygon } from "geojson";

import type { BoostSource } from "#lib/analytics.js";
import type en from "#lib/i18n/locales/en.json";
import type { MobileNavIconName } from "#lib/icons/types.js";
import type { NearbyListing } from "#lib/nearbyPlaces.js";

// Aliased: this module also exports its own v2 activity `Event` type.
import type { AreaReport } from "$types/btcmap-api/AreaReport";
import type { Event as ApiEvent } from "$types/btcmap-api/Event";
import type { PlaceArea } from "$types/btcmap-api/PlaceArea";
import type { PlaceComment } from "$types/btcmap-api/PlaceComment";
import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

// nominatim.openstreetmap.org API
// https://nominatim.org/release-docs/latest/api/Search

// One /search result. With polygon_geojson=1, geojson is the result's own
// geometry: a point or a line for anything without a boundary.
export type NominatimResponse = {
	place_id: number;
	licence: string;
	osm_type: string;
	osm_id: number;
	lat: string;
	lon: string;
	class: string;
	type: string;
	place_rank: number;
	importance: number;
	addresstype?: string;
	name?: string;
	display_name: string;
	boundingbox: [string, string, string, string];
	geojson?: Geometry;
};

// A result with a boundary: what a community's area can be.
export type NominatimArea = NominatimResponse & {
	geojson: Polygon | MultiPolygon;
};

// BACKEND

export type Area = {
	id: string;
	tags: AreaTags;
	created_at: string;
	updated_at: string;
	deleted_at: string;
};

export type AreaTags = {
	type: AreaType;
	name: string;
	description?: string;
	continent: Continents;
	url_alias: string;
	geo_json: GeoJSON;
	"icon:square": string; // countries don't have this tag yet
	organization?: string;
	language?: string;
	population?: string;
	area_km2?: number;
	"verified:date"?: string;
	"population:date"?: string;
	"population:year"?: number;
	"contact:website"?: string;
	"contact:email"?: string;
	"contact:phone"?: string;
	"contact:nostr"?: string;
	"contact:twitter"?: string;
	"contact:meetup"?: string;
	"contact:telegram"?: string;
	"contact:discord"?: string;
	"contact:youtube"?: string;
	"contact:github"?: string;
	"contact:matrix"?: string;
	"contact:geyser"?: string;
	"contact:satlantis"?: string;
	"contact:eventbrite"?: string;
	"contact:reddit"?: string;
	"contact:simplex"?: string;
	"contact:instagram"?: string;
	"contact:whatsapp"?: string;
	"contact:facebook"?: string;
	"contact:linkedin"?: string;
	"contact:rss"?: string;
	"contact:signal"?: string;
	"tips:uri"?: string;
	"tips:lightning_address"?: string;
	"tips:url"?: string;
	sponsor?: boolean;
	// Human-authored camera hints; the API serves numbers despite the
	// historical string typing. Coerced + validated in areaSectionLoad.
	"box:north"?: string | number;
	"box:east"?: string | number;
	"box:south"?: string | number;
	"box:west"?: string | number;
};

export type AreaType = "community" | "country" | "trash";

export type Community = {
	id: string;
	tags: AreaTags & {
		type: "community";
	};
	created_at: string;
	updated_at: string;
	deleted_at: string;
};

export type Continents =
	| "africa"
	| "asia"
	| "europe"
	| "north-america"
	| "oceania"
	| "south-america"
	| "Africa"
	| "Asia"
	| "Europe"
	| "North America"
	| "Oceania"
	| "South America";

// GET /v4/places/{id}/comments: `user_id` only on public comments (#1764)
export type MerchantComment = PlaceComment;

// Derived from Area — the /v4/places/{id}/areas endpoint returns a slightly
// different shape: numeric id, extra alias field, no deleted_at.
export type MerchantArea = Omit<Area, "id" | "deleted_at"> & {
	id: number;
	alias: string;
};

// The country area a place sits in: its alias (the lowercase ISO code, also
// its page's path) and OSM name
export type MerchantCountry = {
	alias: PlaceArea["alias"];
	name: string;
};

export type MerchantPageData = {
	id: string;
	name?: string;
	localizedName?: Record<string, string>;
	lat: number;
	lon: number;
	comments: MerchantComment[];
	areas: MerchantArea[];
	// Alias of the country area the place sits in: its ISO 3166-1 alpha-2
	// code, lowercase ("de")
	countryCode?: PlaceArea["alias"];
	// The country page Details links to
	country?: MerchantCountry;
	// The nearest places, nearest first (#1782)
	nearby: NearbyListing[];
	// The nearby search failed: an empty list then means "unknown", not "none"
	nearbyFailed: boolean;
	activity: MerchantActivityEvent[];
	// The community photos, null when the call failed: the phone leads
	// with them when there are any (#1779)
	photos: PlaceImage[] | null;
	// Additional fields from Element data
	icon?: string;
	address?: string;
	description?: string;
	hours?: string;
	payment?: PayMerchant;
	boosted?: string;
	phone?: string;
	website?: string;
	email?: string;
	twitter?: string;
	instagram?: string;
	facebook?: string;
	thirdParty?: boolean;
	paymentMethod?: string;
	// OSM data for tag functionality
	osmTags: OSMTags;
	// Per-element issues fetched from /v2/elements (v4 doesn't expose them yet)
	issues: Issue[];
	// Place data for BoostButton and other components
	placeData: Place;
	osmViewUrl: string;
	// Unset when the API has none
	osmEditUrl?: string;
};

export type PlaceIssue = {
	element_osm_type: string;
	element_osm_id: number;
	element_name: string;
	issue_code: string;
};

export type IssueType =
	| "date_format"
	| "misspelled_tag"
	| "missing_currency_xbt"
	| "missing_icon"
	| "not_verified"
	| "out_of_date"
	| "out_of_date_soon";

export type Issue = {
	description: string;
	severity: number;
	type: IssueType;
};

export type IssueIcon =
	| "fa-calendar-days"
	| "fa-spell-check"
	| "fa-icons"
	| "fa-clipboard-question"
	| "fa-hourglass-end"
	| "fa-list-check"
	| "fa-hourglass-half";

export type OSMTags = { [key: string]: any };

export type Event = {
	id: number;
	user_id: number;
	element_id: string;
	type: EventType;
	tags: object;
	created_at: string;
	updated_at: string;
	deleted_at: string;
};

export type MerchantActivityEvent = {
	id: number;
	type: EventType;
	user_id: number | undefined;
	user_name: string | undefined;
	user_tip: string | undefined;
	created_at: string;
	updated_at: string;
};

export type EventType = "create" | "update" | "delete";

export type Grade = 1 | 2 | 3 | 4 | 5;

export type User = {
	id: number;
	osm_json: {
		id: number;
		display_name: string;
		description: string;
		img: { href: string } | null;
		account_created: string;
	};
	tags: { "supporter:expires"?: string };
	created_at: string;
	updated_at: string;
	deleted_at: string;
};

// Response shape of GET /v4/areas/{id}/top-editors and /v4/top-editors.
// Used by the Supertaggers list on /country|community/*/activity pages.
export type Tagger = {
	id: number;
	name: string;
	avatar_url: string | null;
	total_edits: number;
	places_created: number;
	places_updated: number;
	places_deleted: number;
	tip_url: string | null;
};

// FRONTEND

// map

// The place the boost flow is open for: `boost` is the end of its active
// boost ("" if none), `source` where the flow was opened from
export type Boost =
	{ id: number; name: string; boost: string; source: BoostSource } | undefined;

export type PayMerchant =
	{ type: string; url?: string; username?: string } | undefined;

// leaderboards

export type TaggerLeaderboard = {
	avatar: string;
	tagger: string;
	id: number;
	created: number;
	updated: number;
	deleted: number;
	total: number;
	tip: string;
};

export type ProfileLeaderboard = { id: number; total: number };

export type ApiLeaderboardArea = {
	id: number;
	alias: string;
	name: string;
	icon: string;
	places_total: number;
	places_verified_1y: number;
	grade: number;
};

// Leaderboard row: API area enriched with its computed rank
export type AreaLeaderboardRow = ApiLeaderboardArea & { position: number };

// tagger

export enum BadgeType {
	Contribution = "contribution",
	Achievement = "achievement",
}

// The key names the badge's texts in the locale files:
// badges.<type>.<key>.title, the same keys the /badges page uses
type BadgeTexts = (typeof en)["badges"];
export type EarnedBadge = {
	[T in BadgeType]: { key: keyof BadgeTexts[T]; icon: string; type: T };
}[BadgeType];

export enum TipType {
	Address = "address",
	Url = "url",
	// A payment URI used whole as the link (bitcoin:), handled by the OS
	Uri = "uri",
}

// events

export interface ActivityEvent extends Event {
	location: string;
	merchantId: string;
	placeId?: number;
	tagger?: User;
}

// misc

export interface GiteaLabel {
	id: number;
	name: string;
	color: string;
	description?: string;
}

export interface GiteaIssue {
	id: number;
	number: number;
	title: string;
	created_at: string;
	html_url: string;
	labels: GiteaLabel[];
	user: {
		login: string;
		avatar_url: string;
		html_url: string;
	};
	comments: number;
	assignees: {
		login: string;
		avatar_url: string;
		html_url: string;
	}[];
}

export type Tickets = GiteaIssue[] | "error" | "maintenance";

export type Theme = "light" | "dark";

// Shape returned by GET /v4/places/saved
export type SavedPlace = {
	id: number;
	name: string;
	lat: number;
	lon: number;
};

export type DonationType = "On-chain" | "Lightning";

export type DropdownLink = {
	url: string;
	external?: boolean;
	icon: MobileNavIconName;
	title: string;
	rel?: string;
};

export type ChartHistory = "7D" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "ALL";

// The `contact:*` tags lifted into one typed object (see areaSectionLoad's
// extractContacts) so consumers stop indexing `area["contact:x"]` per key.
export const AREA_CONTACT_KEYS = [
	"website",
	"email",
	"phone",
	"nostr",
	"twitter",
	"meetup",
	"telegram",
	"discord",
	"youtube",
	"github",
	"matrix",
	"geyser",
	"satlantis",
	"eventbrite",
	"reddit",
	"simplex",
	"instagram",
	"whatsapp",
	"facebook",
	"linkedin",
	"rss",
	"signal",
] as const;
export type AreaContactKey = (typeof AREA_CONTACT_KEYS)[number];
export type AreaContacts = Partial<Record<AreaContactKey, string>>;

export type AreaPageProps = {
	id: string;
	numericId: number;
	name: string;
	tickets: Tickets;
	issues: PlaceIssue[];
	// Bitcoin meetups/conferences whose (lat, lon) lies inside this area's
	// polygon — last 365 days + all future. Fetched on every section so
	// the events tab badge can read the future-event count regardless of
	// which tab is active; the events section renders the full list from
	// this same payload. On non-events sections an upstream hiccup
	// degrades to [], so a stale events endpoint can't take the whole
	// area page down with a 502 — the badge just shows (0) until the
	// endpoint recovers.
	events: AreaEvent[];
	// This area's daily aggregate report history from
	// GET /v4/areas/{id}/reports, newest first (the API returns oldest first;
	// the loader reverses it so consumers can read [0] as the latest snapshot).
	// Fetched per section for stats and merchants; [] for the sections that
	// don't render reports.
	reports: AreaReport[];
	// True when the reports fetch failed on a section that renders them. The
	// section shows an inline error instead of the whole page 502ing, and the
	// AreaMap grade stars fall back to their loading state.
	reportsError: boolean;
	// Full v3 tags, polygon included — the client renders from these instead
	// of re-crawling the world areas feed to recover them (#1174)
	tags: AreaTags;
	contacts: AreaContacts;
	// Validated box:* camera hint; null when absent/invalid (client falls
	// back to fitting the polygon). Camera-only, never containment.
	cameraBbox: [number, number, number, number] | null;
	verifiedDate?: string;
	description?: string;
	iconSquare?: string;
};

// Nullable geographic coordinates (for optional geo data like IP-based location)
export type GeoLocation = {
	lat: number | null;
	lng: number | null;
};

// V4 API Types
export type Place = {
	id: number;
	lat: number;
	lon: number;
	icon: string;
	comments?: number;
	deleted_at?: string; // Only present when fetching with include_deleted=true
	updated_at?: string; // Only present when fetching with updated_since parameter
	boosted_until?: string; // Only present when location is boosted
	// Standard documented fields
	name?: string;
	localized_name?: Record<string, string>;
	address?: string;
	description?: string;
	opening_hours?: string;
	created_at?: string;
	verified_at?: string;
	osm_id?: string;
	osm_url?: string;
	osm_edit_url?: string;
	phone?: string;
	website?: string;
	twitter?: string;
	facebook?: string;
	instagram?: string;
	email?: string;
	// OSM contact fields
	"osm:contact:instagram"?: string;
	"osm:contact:twitter"?: string;
	"osm:contact:facebook"?: string;
	"osm:contact:phone"?: string;
	"osm:contact:website"?: string;
	"osm:contact:email"?: string;
	// Third party app requirement
	required_app_url?: string;
	// OSM payment method fields
	"osm:payment:onchain"?: "yes";
	"osm:payment:lightning"?: "yes";
	"osm:payment:lightning_contactless"?: "yes";
	"osm:payment:bitcoin"?: "yes";
	"osm:payment:uri"?: string;
	"osm:payment:coinos"?: string;
	"osm:payment:pouch"?: string;
	"osm:payment:lightning:companion_app_url"?: string;
	// OSM category fields
	"osm:amenity"?: string;
	"osm:category"?: string;
	// OSM address parts, for the merchant page's structured data
	"osm:addr:street"?: string;
	"osm:addr:housenumber"?: string;
	"osm:addr:postcode"?: string;
	"osm:addr:city"?: string;
	"osm:addr:country"?: string;
	// What kind of place and what it offers, for the place page (#1778)
	"osm:shop"?: string;
	"osm:tourism"?: string;
	"osm:leisure"?: string;
	"osm:craft"?: string;
	"osm:office"?: string;
	"osm:diet:vegan"?: string;
	"osm:diet:vegetarian"?: string;
	"osm:wheelchair"?: string;
	"osm:outdoor_seating"?: string;
	"osm:takeaway"?: string;
	"osm:delivery"?: string;
	"osm:internet_access"?: string;
	// OSM tags that might be useful
	"osm:survey:date"?: string;
	"osm:check_date"?: string;
	"osm:check_date:currency:XBT"?: string;
	"osm:note"?: string;
};

// Worker progress tracking
export interface ProgressUpdate {
	percent: number;
	itemsParsed?: number;
	totalItems?: number;
	status: "downloading" | "parsing" | "filtering" | "complete";
}

// Response item of GET /v4/areas/{id_or_alias}/events: btcmap-api's `Item`
// in src/rest/v4/events.rs, generated as `Event`. `ends_at` is omitted, not
// null, when an event has no end time.
export type AreaEvent = ApiEvent;
