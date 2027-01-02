// Privacy-focused analytics using Umami
// No cookies, no PII, GDPR compliant
// Only enabled in production

import type { PasswordChange } from "#lib/account.js";
import type { FailureStatus } from "#lib/apiError.js";
import { failureStatus } from "#lib/apiError.js";
import type { AppConfig, StoreKey } from "#lib/apps.js";
import type { BoostMonths } from "#lib/boost.js";
import type { DirectionsPlatform } from "#lib/directions.js";
import type { BasemapId } from "#lib/map/basemaps.js";
import type { VerifiedFilterYears } from "#lib/map/verifiedFilter.js";
import type { MerchantListMode } from "#lib/merchantListStore.js";
import type { AddEntryMethod } from "#lib/placementMode.js";
import type { SavedItemType } from "#lib/savedItems.js";
import type { VerifyAnswer } from "#lib/verifyLocation.js";

import { dev } from "$app/env";

const ANALYTICS_HOSTNAME = "btcmap.org";

// Every event and the data it carries: `undefined` for none. trackEvent
// takes exactly this payload, so a funnel's dimensions can't drift between
// the sites that fire it. Keep the keys sorted; a new event goes in its
// place, not at the end. Keys already in Umami keep their names, casing
// included, so its reports stay continuous.
// A *_failure status (failureStatus in apiError.ts), or the refusal the
// flow names itself: the name belongs to someone else, or has other
// characters than the API takes (#1799)
type UsernameFailure = FailureStatus | "taken" | "invalid";

type EventPayloads = {
	account_button_click: { logged_in: boolean };
	account_nostr_auth_url_click: undefined;
	account_nostr_forget_click: undefined;
	account_nostr_link_click: { method: NostrSignMethod };
	account_nostr_link_failure: {
		method: NostrSignMethod;
		status: NostrFailureStatus | "taken";
	};
	account_nostr_link_success: { method: NostrSignMethod };
	account_nostr_options_toggle: { open: boolean };
	account_nostr_unlink_click: undefined;
	account_nostr_unlink_failure: { status: FailureStatus };
	account_nostr_unlink_open: undefined;
	account_nostr_unlink_success: undefined;
	account_password_change_click: undefined;
	account_password_change_failure: {
		status: FailureStatus | Exclude<PasswordChange, "changed">;
	};
	account_password_change_success: undefined;
	account_username_save_click: undefined;
	account_username_save_failure: { status: UsernameFailure };
	account_username_save_success: undefined;
	add_location_click: undefined;
	add_place_address_jump: undefined;
	add_place_address_prefill: { outcome: "hit" | "miss" };
	add_place_confirm: undefined;
	add_place_details_back: undefined;
	add_place_details_enter: undefined;
	add_place_enter: { method: AddEntryMethod };
	add_place_move_pin_click: undefined;
	add_place_move_pin_success: undefined;
	add_place_nearby_candidate_click: { placeId: number };
	add_place_nearby_continue: undefined;
	add_place_nearby_shown: { count: number };
	add_place_osm_edit_click: undefined;
	add_place_review_back: undefined;
	add_place_review_enter: undefined;
	add_place_review_queue_click: undefined;
	add_place_submit_failure: { attributed: boolean; status: FailureStatus };
	add_place_submit_success: { attributed: boolean };
	add_place_tagger_guide_click: undefined;
	app_click: { app: AppConfig["id"]; source: AppLinkSource };
	app_store_click: {
		app: AppConfig["id"];
		store: StoreKey;
		source: AppLinkSource;
	};
	// The boost funnel (#1748): a Boost button opens the flow, the duration
	// button asks for the invoice, success is a paid invoice
	boost_click: { source: BoostSource };
	boost_invoice_click: BoostFunnelData;
	boost_invoice_failure: BoostFunnelData & { status: FailureStatus };
	boost_layer_toggle: undefined;
	boost_share_click: undefined;
	boost_success: BoostFunnelData;
	browser_language: {
		language: string;
		language_code: string;
		language_region?: string;
	};
	category_filter: { category: string; mode: MerchantListMode };
	comment_add_click: { source: CommentSource };
	comment_add_failure: { source: CommentSource; status: FailureStatus };
	comment_add_success: { source: CommentSource; public: boolean };
	community_map_click: undefined;
	drawer_collapse_button_click: undefined;
	drawer_swipe_collapse: undefined;
	drawer_swipe_dismiss: undefined;
	drawer_swipe_expand: undefined;
	enable_precise_distances_click: undefined;
	heatmap_layer_toggle: { enabled: boolean };
	home_button_click: undefined;
	issues_map_click: { source: IssuesMapSource };
	join_us_link_click: { target: JoinUsTarget };
	language_switch: { language: string };
	layer_change: { layer: BasemapId };
	layers_panel_open: undefined;
	locate_click: undefined;
	login_create_account_click: undefined;
	login_method_switch: { method: "username" | "nostr" };
	login_nostr_auth_url_click: undefined;
	login_nostr_bunker_click: { method: "bunker" };
	login_nostr_connect_copy_click: { method: "copy" };
	login_nostr_connect_open_click: { method: "open" };
	login_nostr_connect_qr_click: { method: "qr" };
	login_nostr_extension_click: { method: "extension" };
	login_nostr_failure: { method: NostrSignMethod; status: NostrFailureStatus };
	login_nostr_forget_click: undefined;
	login_nostr_nsec_click: { method: "nsec" };
	login_nostr_options_toggle: { open: boolean };
	login_nostr_saved_click: { method: "saved" };
	login_nostr_success: { method: NostrSignMethod };
	login_password_success: undefined;
	merchant_country_click: undefined;
	merchant_list_item_click: { mode: MerchantListMode };
	merchant_name_click: undefined;
	// A place in the place page's Nearby list; `deleted` when the page is a
	// removed place's, where the list leads the page
	merchant_nearby_click: { deleted: boolean };
	// The map link a removed place shows when nothing is nearby
	merchant_nearby_map_click: undefined;
	merchant_profile_click: undefined;
	// Share: the place page's (beside Save in the header, or in the action
	// row) and the drawers' action row
	merchant_share_click: { source: MerchantShareSource };
	modal_scroll_hint_click: undefined;
	my_account_click: undefined;
	my_comments_click: undefined;
	my_comments_delete_cancel: undefined;
	my_comments_delete_click: undefined;
	my_comments_delete_failure: { status: FailureStatus };
	my_comments_delete_success: undefined;
	my_comments_place_click: undefined;
	my_comments_visibility_click: { to: CommentVisibility };
	my_comments_visibility_failure: {
		to: CommentVisibility;
		status: FailureStatus;
	};
	my_comments_visibility_success: { to: CommentVisibility };
	my_notes_click: undefined;
	my_notes_row_click: undefined;
	my_photos_click: undefined;
	my_photos_tile_click: { link: "photo" | "place" };
	nav_menu_open: { variant: "main" | "communities" };
	navigate_click: { source: NavigateSource; platform: DirectionsPlatform };
	note_add_click: { method: NoteAddMethod };
	note_add_failure: { method: NoteAddMethod; status: FailureStatus };
	note_add_success: { method: NoteAddMethod; icon: string; public: boolean };
	note_delete_click: undefined;
	note_delete_failure: { status: FailureStatus };
	note_delete_success: undefined;
	note_edit_click: undefined;
	note_edit_failure: { status: FailureStatus };
	note_edit_success: { text: boolean; icon: boolean };
	note_open: { source: "map" | "link" };
	note_prompt_create_account_click: undefined;
	note_prompt_login_click: undefined;
	note_visibility_change: { public: boolean };
	opening_hours_toggle: { open: boolean; source: OpeningHoursSource };
	place_missing_field_click: {
		field: MissingField;
		source: MissingFieldSource;
	};
	place_photo_add_click: {
		source: PlacePhotoSource;
		entry: PlacePhotoAddEntry;
		signedIn: boolean;
	};
	place_photo_add_failure: {
		source: PlacePhotoSource;
		count: number;
		status: FailureStatus;
	};
	place_photo_add_success: { source: PlacePhotoSource; count: number };
	place_photo_delete_cancel: { source: PlacePhotoSource };
	place_photo_delete_click: { source: PlacePhotoSource };
	place_photo_delete_failure: {
		source: PlacePhotoSource;
		status: FailureStatus;
	};
	place_photo_delete_success: { source: PlacePhotoSource };
	place_photo_link_copy: { source: PlacePhotoSource };
	place_photo_menu_open: { source: PlacePhotoSource };
	place_photo_open: {
		source: PlacePhotoSource;
		index: number;
		via: PlacePhotoOpenVia;
	};
	place_photo_prompt_create_account_click: undefined;
	place_photo_prompt_login_click: undefined;
	place_photo_reorder_cancel: { source: PlacePhotoSource };
	place_photo_reorder_click: { source: PlacePhotoSource };
	place_photo_reorder_failure: {
		source: PlacePhotoSource;
		status: FailureStatus;
	};
	place_photo_reorder_success: { source: PlacePhotoSource; count: number };
	place_photo_strip_scroll: {
		source: PlacePhotoSource;
		direction: "back" | "forward";
	};
	place_photo_upload_undo_click: { source: PlacePhotoSource; count: number };
	place_photo_upload_undo_success: { source: PlacePhotoSource; count: number };
	place_photo_view: { source: PlacePhotoSource; index: number };
	save_item_toggle: {
		saved: boolean;
		type: SavedItemType;
		source: "save_button" | "save_prompt";
	};
	save_prompt_create_account_click: { type: SavedItemType };
	save_prompt_login_click: { type: SavedItemType };
	save_prompt_shown: { type: SavedItemType };
	search_bar_tap_expand: undefined;
	search_input_focus: { source: "panel" };
	search_no_results: undefined;
	search_query: undefined;
	search_sheet_swipe_collapse: undefined;
	search_sheet_swipe_expand: undefined;
	search_sheet_tap_expand: undefined;
	show_all_on_map_click: undefined;
	signup_button_click: { source: SignupEntry };
	signup_create_account_failure: {
		source: SignupSource;
		status: UsernameFailure;
	};
	signup_create_account_success: { source: SignupSource };
	// The signup password's Show/Hide button (#1720)
	signup_password_reveal_toggle: { revealed: boolean };
	verified_filter_change: {
		years: `${NonNullable<VerifiedFilterYears>}` | "any";
	};
	verify_location_click: { source: VerifyLocationSource };
	verify_location_submit_failure: { status: FailureStatus };
	verify_location_submit_success: undefined;
	// The drawer's "still accepts bitcoin?" card on a place not verified in
	// a year (#1620); an answer also fires verify_location_click
	verify_prompt_answer: { answer: VerifyAnswer; source: VerifyPromptSource };
	verify_prompt_shown: { source: VerifyPromptSource };
	worldview_toggle: { enabled: boolean };
};

export type EventName = keyof EventPayloads;

// The events that carry no data, for code that picks a name at runtime
// (e.g. per-gesture event tables) and fires it bare.
export type BareEventName = {
	[N in EventName]: EventPayloads[N] extends undefined ? N : never;
}[EventName];

// How the add-note card was opened (note_add_click breakdown).
export type NoteAddMethod = "menu" | "right_click" | "long_press";

// Where the comment flow was opened from (funnel breakdown).
export type CommentSource = "map_drawer" | "area_drawer" | "merchant_page";

// What a comment is switched to on My comments (my_comments_visibility_*).
export type CommentVisibility = "public" | "anonymous";

// Where the boost flow was opened from (funnel breakdown): the comment
// flow's surfaces, the Boost link on an area page's place cards, and the
// place drawer of /user/saved
export type BoostSource = CommentSource | "area_card" | "saved_drawer";

// What the invoice steps of the boost funnel report
export type BoostFunnelData = { source: BoostSource; months: BoostMonths };

// Which link opened the /map?issues worklist (issues_map_click breakdown).
export type IssuesMapSource = "area_maintain" | "map_menu" | "tagging_issues";

// Which Navigate link was tapped (navigate_click breakdown); area_card is the
// address link on the area page's merchant highlights
export type NavigateSource =
	"map_drawer" | "area_drawer" | "merchant_page" | "area_card";

// Which link opened /verify-location (verify_location_click breakdown).
// Arrivals without a click (Android app, shared links, the PWA shortcut)
// only show up as submits.
export type VerifyLocationSource =
	"map_drawer" | "area_drawer" | "issues_row" | "merchant_page" | "add_place";

// The drawers that show a place's details (MerchantDetailsContent): the
// source of every event fired from there
export type DrawerSurface = "map_drawer" | "area_drawer";

// Where a place's Share button was pressed
export type MerchantShareSource = "header" | "actions" | DrawerSurface;

// Where "still accepts bitcoin?" was asked (verify_prompt_* breakdown).
export type VerifyPromptSource = Extract<
	VerifyLocationSource,
	"map_drawer" | "area_drawer" | "merchant_page"
>;

// The place details an "Add" link offers to fill in on OSM, and where the
// link was (place_missing_field_click)
export type MissingField = "hours" | "phone";
export type MissingFieldSource = "merchant_page" | "map_drawer" | "area_drawer";

// Where the week of opening hours was opened or closed
// (opening_hours_toggle breakdown)
export type OpeningHoursSource =
	"merchant_page" | "map_drawer" | "area_drawer" | "area_card";

// Where the photo strip, viewer or My photos was used (funnel breakdown).
export type PlacePhotoSource =
	"merchant_page" | "map_drawer" | "area_drawer" | "my_photos";
// Which Add photo was pressed: the header's, the empty row, the page grid's
// "photo": the Add photo on the phone's lead photo (#1793)
export type PlacePhotoAddEntry = "header" | "empty" | "grid" | "photo";
// How the viewer opened: a tile, a ?photo= link, the page grid's All photos
export type PlacePhotoOpenVia = "tile" | "deeplink" | "all";

// Which Nostr transport signed the login or link.
export type NostrSignMethod =
	"extension" | "nsec" | "saved" | "bunker" | "qr" | "open" | "copy";

// Why a Nostr login or link failed: an API failure, or what went wrong on
// the signing side. "signer" is a signer that answered with an error, a
// user's own reject included: extensions and bunkers word that freely, so
// it can't be told apart reliably.
export type NostrFailureStatus =
	| Exclude<FailureStatus, "client">
	| "no_extension"
	| "invalid"
	| "timeout"
	| "relay"
	| "signer";

// Which page's app buttons were used: the home page's or /apps (app_click
// and app_store_click breakdown).
export type AppLinkSource = "home" | "apps";

// Where a "Sign up" link was followed from, and where the account was made.
export type SignupEntry = "user_menu" | "map_menu" | "add_place";
export type SignupSource = "signup_page" | "auth_prompt";

// The /join-us guide's links and the home page's call to action.
export type JoinUsTarget =
	| "countries"
	| "communities"
	| "maintain-example"
	| "osm-signup"
	| "matrix"
	| "osm-about"
	| "home-cta";

// The payload argument for an event: none for `undefined`, required
// otherwise. Distributes over a union of names (e.g. a per-mode event
// table), accepting any of their payloads.
type PayloadArgs<N extends EventName> = N extends EventName
	? EventPayloads[N] extends undefined
		? []
		: [eventData: EventPayloads[N]]
	: never;

declare global {
	interface Window {
		umami?: {
			track: (eventName: string, eventData?: Record<string, unknown>) => void;
		};
	}
}

export const trackEvent = <N extends EventName>(
	eventName: N,
	...[eventData]: PayloadArgs<N>
): void => {
	if (dev) return;
	if (typeof window === "undefined") return;
	if (window.location.hostname !== ANALYTICS_HOSTNAME) return;
	if (!window.umami) return;

	window.umami.track(eventName, eventData);
};

// The events whose payload carries a failure status
type FailureEventName = {
	[N in EventName]: EventPayloads[N] extends { status: unknown }
		? FailureStatus extends EventPayloads[N]["status"]
			? N
			: never
		: never;
}[EventName];

// A funnel's *_failure event for `error`, with the rest of its payload.
// Nothing fires when the session the call was made for has ended: that is
// no failure of the user's.
export const trackFailure = <N extends FailureEventName>(
	eventName: N,
	eventData: Omit<EventPayloads[N], "status">,
	error: unknown,
): void => {
	const status = failureStatus(error);
	if (status === null) return;
	// One cast: TypeScript can't see that Omit<P, "status"> & { status }
	// is P again for a generic P
	trackEvent(
		eventName,
		...([{ ...eventData, status }] as unknown as PayloadArgs<N>),
	);
};

export const trackBrowserLanguage = (): void => {
	const language = navigator.language || "unknown";
	const [languageCode, languageRegion] = language.split("-");
	trackEvent("browser_language", {
		language,
		language_code: languageCode,
		...(languageRegion && { language_region: languageRegion }),
	});
};
