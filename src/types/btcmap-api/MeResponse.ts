import type { Role } from "./Role";
import type { SavedArea } from "./SavedArea";
import type { SavedPlace } from "./SavedPlace";

export type MeResponse = {
	id: number;
	name: string;
	// Optional display name shown publicly; `null` falls back to `name`.
	display_name: string | null;
	roles: Array<Role>;
	saved_places: Array<SavedPlace>;
	saved_areas: Array<SavedArea>;
	// Area ids the user is restricted to when acting as an event manager.
	// Empty means unrestricted.
	geofence: Array<number>;
	// Bech32 npub (`npub1...`) of the Nostr identity linked to this user,
	// or `null` when no pubkey is linked.
	npub: string | null;
	// Numeric OpenStreetMap user id linked to this account, or `null`.
	osm_id: number | null;
	// OpenStreetMap display name cached at link/login time.
	osm_username: string | null;
};
