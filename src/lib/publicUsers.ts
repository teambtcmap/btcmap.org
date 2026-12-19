import { API_BASE } from "#lib/api-base.js";
import { errorStatus } from "#lib/apiError.js";
import api from "#lib/axios.js";

import type { PublicUser } from "$types/btcmap-api/PublicUser";

// Who wrote a public comment (#1764). Public comments carry the author's
// `user_id` only; the API's public profile (`GET /v4/users/{id}`) names
// them, and their avatar has its own URL.

const isPublicUser = (data: unknown): data is PublicUser => {
	if (typeof data !== "object" || data === null) return false;
	const { id, name, display_name } = data as Record<string, unknown>;
	return (
		typeof id === "number" &&
		typeof name === "string" &&
		(display_name === null || typeof display_name === "string")
	);
};

// One request per user for the session, shared while it's in flight: a
// place page names the same author once however many comments they wrote.
// A gone user (404) stays answered; any other failure is asked again next
// time.
const cache = new Map<PublicUser["id"], Promise<PublicUser | null>>();

export const resetPublicUserCache = () => cache.clear();

// After the user renamed themselves (account.changeUsername)
export const forgetPublicUser = (id: PublicUser["id"]) => cache.delete(id);

// The user, or null when they're gone or the lookup failed: a comment then
// shows no author, like an anonymous one
export const getPublicUser = (
	id: PublicUser["id"],
): Promise<PublicUser | null> => {
	const cached = cache.get(id);
	if (cached) return cached;
	const request = api
		.get<unknown>(`${API_BASE}/v4/users/${id}`)
		.then((res) => {
			if (!isPublicUser(res.data)) {
				console.error(`public user ${id}: unexpected response`);
				cache.delete(id);
				return null;
			}
			return res.data;
		})
		.catch((error) => {
			const status = errorStatus(error);
			if (status !== 404) {
				console.error(`public user ${id}: lookup failed`, status);
				cache.delete(id);
			}
			return null;
		});
	cache.set(id, request);
	return request;
};

// The name the API shows publicly: the display name when set, else the
// username
export const authorName = (
	user: Pick<PublicUser, "name" | "display_name">,
): string => user.display_name?.trim() || user.name;

// 404 when the user has no avatar; the caller shows the account icon then
export const userAvatarUrl = (id: PublicUser["id"], px: number): string =>
	`${API_BASE}/v4/users/${id}/avatar?w=${px}&h=${px}`;
