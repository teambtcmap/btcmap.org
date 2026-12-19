import type { AxiosRequestConfig } from "axios";
import axios from "axios";
import { get } from "svelte/store";

import { API_BASE } from "#lib/api-base.js";
import { BadResponseError } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import type { CurrentUser } from "#lib/currentUser.js";
import { session } from "#lib/session.js";

import type { PatchPlaceCommentArgs } from "$types/btcmap-api/PatchPlaceCommentArgs";
import type { PlaceCommentListItem } from "$types/btcmap-api/PlaceCommentListItem";
import type { PlaceCommentQuote } from "$types/btcmap-api/PlaceCommentQuote";
import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";
import type { PostPlaceCommentResponse } from "$types/btcmap-api/PostPlaceCommentResponse";

// The btcmap API's place comments. Posting one needs no account, so unlike
// the other authed calls the post and its quote work signed out too. Signed
// in, they carry the Bearer: the API then
// links the comment to the account, so its author can manage it later
// (#1764), and quotes an admin or root the admin price. The API reads an
// unknown or revoked token as no token, so a stale session can't block a
// comment. Signed out, they go out without one.
type CommentClient = Pick<AuthedClient, "get" | "post">;

const signedOutClient: CommentClient = {
	get: (url, config) => axios.get(url, config),
	post: (url, body, config) => axios.post(url, body, config),
};

const commentClient = (): CommentClient =>
	get(session) ? authedClient() : signedOutClient;

const COMMENTS_URL = `${API_BASE}/v4/place-comments`;

type PostCommentConfig = Pick<AxiosRequestConfig, "signal" | "timeout">;

type CommentDraft = {
	placeId: PostPlaceCommentArgs["place_id"];
	text: PostPlaceCommentArgs["comment"];
	// The user the API confirmed for the session's token, or null
	me: CurrentUser | null;
	// The form's "Post as <name>" (#1764)
	postAsMe: boolean;
};

// What the form orders. Only a user the API confirmed can post publicly:
// signed out, or with a token it no longer takes, it sees no user, and a
// comment ordered public would be stored public with no author. So without
// one `anonymous` is left out (its default is true); with one, the comment
// is linked to the account and is public only if they opted in.
export const commentArgs = ({
	placeId,
	text,
	me,
	postAsMe,
}: CommentDraft): PostPlaceCommentArgs => ({
	place_id: placeId,
	comment: text.trim(),
	...(me ? { anonymous: !postAsMe } : {}),
});

// Orders the invoice that publishes a comment
export const postPlaceComment = async (
	args: PostPlaceCommentArgs,
	config: PostCommentConfig,
	client: CommentClient = commentClient(),
): Promise<PostPlaceCommentResponse> => {
	const res = await client.post<PostPlaceCommentResponse>(
		COMMENTS_URL,
		args,
		config,
	);
	return res.data;
};

// What publishing a comment costs the caller, in sats
export const fetchCommentQuote = async (
	client: CommentClient = commentClient(),
): Promise<PlaceCommentQuote["quote_sat"]> => {
	const res = await client.get<unknown>(`${COMMENTS_URL}/quote`);
	const quote = (res.data as Partial<PlaceCommentQuote> | null)?.quote_sat;
	if (typeof quote !== "number") {
		throw new BadResponseError("comment quote returned an unexpected response");
	}
	return quote;
};

// Managing a comment takes its author's account: the list ("My comments",
// #1765), the public/anonymous switch and the delete.

const isComment = (item: unknown): item is PlaceCommentListItem => {
	if (typeof item !== "object" || item === null) return false;
	const c = item as Record<string, unknown>;
	return (
		typeof c.id === "number" &&
		typeof c.place_id === "number" &&
		typeof c.text === "string" &&
		typeof c.anonymous === "boolean" &&
		typeof c.created_at === "string"
	);
};

const newestFirst = (a: PlaceCommentListItem, b: PlaceCommentListItem) =>
	Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id;

// The comments the user posted while signed in, newest first by when each
// was posted: the API lists them by their last edit, oldest first, and a
// visibility switch counts as an edit. Deleted ones only come with
// include_deleted, never asked for; dropped all the same.
export const fetchMyComments = async (
	client: AuthedClient = authedClient(),
): Promise<PlaceCommentListItem[]> => {
	const res = await client.get<unknown>(`${API_BASE}/v4/users/me/comments`);
	if (!Array.isArray(res.data)) {
		throw new BadResponseError("my comments returned an unexpected response");
	}
	return res.data
		.filter(isComment)
		.filter((c) => !c.deleted_at)
		.sort(newestFirst);
};

const commentUrl = (id: PlaceCommentListItem["id"]) => `${COMMENTS_URL}/${id}`;

export const patchPlaceComment = async (
	id: PlaceCommentListItem["id"],
	args: PatchPlaceCommentArgs,
	client: AuthedClient = authedClient(),
): Promise<PlaceCommentListItem> => {
	const res = await client.patch<unknown>(commentUrl(id), args);
	if (!isComment(res.data)) {
		throw new BadResponseError("comment patch returned an unexpected response");
	}
	return res.data;
};

export const deletePlaceComment = async (
	id: PlaceCommentListItem["id"],
	client: AuthedClient = authedClient(),
): Promise<void> => {
	await client.delete(commentUrl(id));
};
