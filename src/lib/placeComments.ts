import type { AxiosRequestConfig } from "axios";
import axios from "axios";
import { get } from "svelte/store";

import { API_BASE } from "#lib/api-base.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import { session } from "#lib/session.js";

import type { PostPlaceCommentArgs } from "$types/btcmap-api/PostPlaceCommentArgs";
import type { PostPlaceCommentResponse } from "$types/btcmap-api/PostPlaceCommentResponse";

type PostCommentConfig = Pick<AxiosRequestConfig, "signal" | "timeout">;

// Orders the invoice that publishes a comment. Signed in, the request
// carries the Bearer, so the API links the comment to the account and its
// author can manage it later (#1764); it stays anonymous, the API's default
// while `anonymous` is left out. The API reads an unknown or revoked token
// as no token, so a stale session can't block a comment. Signed out, it goes
// out as before, without one.
export const postPlaceComment = async (
	args: PostPlaceCommentArgs,
	config: PostCommentConfig,
	client: AuthedClient | null = get(session) ? authedClient() : null,
): Promise<PostPlaceCommentResponse> => {
	const url = `${API_BASE}/v4/place-comments`;
	const res = client
		? await client.post<PostPlaceCommentResponse>(url, args, config)
		: await axios.post<PostPlaceCommentResponse>(url, args, config);
	return res.data;
};
