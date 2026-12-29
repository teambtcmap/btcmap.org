import type { EventAuthor } from "./EventAuthor";

// Event row as embedded in a search result. The search response uses `type`
// as its result-kind discriminator (`area`, `place`, `event`), so the event's
// own category is exposed as `event_type` here instead of `type` to avoid a
// duplicate JSON key.
export type SearchedEvent = {
	id: number;
	lat: number;
	lon: number;
	name: string;
	website: string;
	// Free-form event category, e.g. `meetup`, `conference` or `other`.
	event_type: string;
	// Review state: `pending`, `live` or `rejected`.
	status: string;
	submitted_by?: EventAuthor;
	place_osm_id?: string;
	description?: string;
	starts_at: string;
	ends_at?: string;
	updated_at?: string;
	deleted_at?: string;
};
