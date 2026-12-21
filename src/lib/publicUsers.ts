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

// The user, or null when they're gone (404). Rejects when the lookup failed
// (network, 5xx, a response that isn't a user): that says nothing about the
// author, so a comment card must not call them anonymous.
export const getPublicUser = (
	id: PublicUser["id"],
): Promise<PublicUser | null> => {
	const cached = cache.get(id);
	if (cached) return cached;
	const request = api
		.get<unknown>(`${API_BASE}/v4/users/${id}`)
		.catch((error) => {
			if (errorStatus(error) === 404) return null;
			throw error;
		})
		.then((res) => {
			if (res === null) return null;
			if (!isPublicUser(res.data))
				throw new Error(`public user ${id}: unexpected response`);
			return res.data;
		})
		.catch((error) => {
			console.warn(`public user ${id}: lookup failed`, errorStatus(error));
			cache.delete(id);
			throw error;
		});
	cache.set(id, request);
	return request;
};

// The name the API shows publicly: the display name when set, else the
// username
export const authorName = (
	user: Pick<PublicUser, "name" | "display_name">,
): string => user.display_name?.trim() || user.name;

// Who a comment card names (#1793): the author once their profile is
// known; anonymous for a comment posted without a name and for one whose
// author is gone (404); unknown, with no name at all, when the lookup failed,
// as the author may well exist; pending while the lookup runs
export type CommentAuthor =
	| { kind: "pending" }
	| { kind: "anonymous" }
	| { kind: "unknown" }
	| { kind: "user"; user: PublicUser };

// What getPublicUser answered: the user, null for a gone one, "failed" when
// it rejected; undefined until it settles
export type PublicUserLookup = PublicUser | null | "failed" | undefined;

// An answer about another user (a reused card that switched comments) is
// still pending for this one.
export const commentAuthor = (
	authorId: PublicUser["id"] | undefined,
	lookup: PublicUserLookup,
): CommentAuthor => {
	if (authorId === undefined || lookup === null) return { kind: "anonymous" };
	if (lookup === "failed") return { kind: "unknown" };
	if (lookup === undefined || lookup.id !== authorId)
		return { kind: "pending" };
	return { kind: "user", user: lookup };
};
// 404 when the user has no avatar; the caller shows the account icon then
export const userAvatarUrl = (id: PublicUser["id"], px: number): string =>
	`${API_BASE}/v4/users/${id}/avatar?w=${px}&h=${px}`;
