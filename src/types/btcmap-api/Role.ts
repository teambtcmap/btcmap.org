// A user's role, sent as its snake_case name, e.g. `places_source`.
export type Role =
	| "user"
	| "admin"
	| "root"
	| "places_source"
	| "event_manager"
	| "area_manager"
	| "dashboard";
