import type { CommentVisibility } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { API_BASE } from "#lib/api-base.js";
import { BadResponseError, errorStatus } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import { updateSinglePlace } from "#lib/sync/places.js";
import { errToast, successToast } from "#lib/utils.js";

import type { PatchPlaceCommentArgs } from "$types/btcmap-api/PatchPlaceCommentArgs";
import type { PlaceCommentListItem } from "$types/btcmap-api/PlaceCommentListItem";

// "My comments" (#1765): the comments the signed-in user posted while
// signed in (#1764 links them to the account), with a switch between
// public and anonymous and a delete. Older comments and ones posted signed
// out have no author, so they never show up here.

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

// Newest first by when each was posted: the API lists them by their last
// edit, oldest first, and switching visibility counts as an edit. Deleted
// ones only come with include_deleted, never asked for; dropped all the same.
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

const commentUrl = (id: PlaceCommentListItem["id"]) =>
	`${API_BASE}/v4/place-comments/${id}`;

// 404: deleted meanwhile (by its author elsewhere, or a moderator)
const isGone = (error: unknown) => errorStatus(error) === 404;

type CommentAction = {
	comment: PlaceCommentListItem;
	// The caller's $_, so this module stays free of the i18n store
	t: (key: string) => string;
};

type SwitchResult =
	| { outcome: "switched"; comment: PlaceCommentListItem }
	| { outcome: "gone" }
	| { outcome: "failed" };

// Public ↔ anonymous. Failures are already reported to the user.
export const switchCommentVisibility = async ({
	comment,
	t,
}: CommentAction): Promise<SwitchResult> => {
	const to: CommentVisibility = comment.anonymous ? "public" : "anonymous";
	trackEvent("my_comments_visibility_click", { to });
	try {
		const body: PatchPlaceCommentArgs = { anonymous: to === "anonymous" };
		const res = await authedClient().patch<unknown>(
			commentUrl(comment.id),
			body,
		);
		if (!isComment(res.data)) {
			throw new BadResponseError(
				"comment patch returned an unexpected response",
			);
		}
		trackEvent("my_comments_visibility_success", { to });
		successToast(
			t(to === "public" ? "myComments.madePublic" : "myComments.madeAnonymous"),
		);
		return { outcome: "switched", comment: res.data };
	} catch (error) {
		trackFailure("my_comments_visibility_failure", { to }, error);
		console.error("my comments: visibility switch failed", errorStatus(error));
		if (isGone(error)) {
			errToast(t("myComments.gone"));
			return { outcome: "gone" };
		}
		errToast(t("myComments.visibilityFailed"));
		return { outcome: "failed" };
	}
};

export const askCommentDelete = () => trackEvent("my_comments_delete_click");

// "deleted" or "gone" once the comment is off the place; a failure is
// already reported to the user
export const confirmCommentDelete = async ({
	comment,
	t,
}: CommentAction): Promise<"deleted" | "gone" | "failed"> => {
	try {
		await authedClient().delete(commentUrl(comment.id));
		trackEvent("my_comments_delete_success");
		successToast(t("myComments.deleted"));
		// The API lowers the place's comment count; refresh the synced copy
		// the map drawers read. Best effort, it handles its own failures.
		void updateSinglePlace(comment.place_id);
		return "deleted";
	} catch (error) {
		trackFailure("my_comments_delete_failure", {}, error);
		console.error("my comments: delete failed", errorStatus(error));
		if (isGone(error)) {
			errToast(t("myComments.gone"));
			return "gone";
		}
		errToast(t("myComments.deleteFailed"));
		return "failed";
	}
};
