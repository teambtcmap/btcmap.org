import type { AxiosRequestConfig } from "axios";
import axios from "axios";
import { get } from "svelte/store";

import { API_BASE } from "#lib/api-base.js";
import { BadResponseError } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import { session } from "#lib/session.js";

import type { PlaceCommentQuote } from "$types/btcmap-api/PlaceCommentQuote";
import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";
import type { PostPlaceCommentResponse } from "$types/btcmap-api/PostPlaceCommentResponse";

// Posting a comment needs no account, so unlike the other authed calls
// these work signed out too. Signed in, they carry the Bearer: the API then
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

// Orders the invoice that publishes a comment. It stays anonymous: the
// API's default while `anonymous` is left out.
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
