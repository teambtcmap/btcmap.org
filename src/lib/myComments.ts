import type { CommentVisibility } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import { deletePlaceComment, patchPlaceComment } from "#lib/placeComments.js";
import { updateSinglePlace } from "#lib/sync/places.js";
import { errToast, successToast } from "#lib/utils.js";

import type { PlaceCommentListItem } from "$types/btcmap-api/PlaceCommentListItem";

// What "My comments" (#1765) does with a comment: switch it between public
// and anonymous, or delete it. The API calls live in placeComments.ts; the
// tracking and the toasts live here, so the page stays thin.

type CommentAction = {
	comment: PlaceCommentListItem;
	// The caller's $_, so this module stays free of the i18n store
	t: (key: string) => string;
};

// "gone": a 404, the comment was deleted meanwhile (by its author
// elsewhere, or a moderator), so it leaves the list. Either way the user
// has been told.
type Failed = { outcome: "gone" } | { outcome: "failed" };

type SwitchResult =
	{ outcome: "switched"; comment: PlaceCommentListItem } | Failed;

type DeleteResult = { outcome: "deleted" } | Failed;

// Shared by both actions once their own failure event is reported
const reportFailure = (
	error: unknown,
	failedKey: "myComments.visibilityFailed" | "myComments.deleteFailed",
	t: CommentAction["t"],
): Failed => {
	console.error(`my comments: ${failedKey}`, errorStatus(error));
	if (errorStatus(error) === 404) {
		errToast(t("myComments.gone"));
		return { outcome: "gone" };
	}
	errToast(t(failedKey));
	return { outcome: "failed" };
};

export const switchCommentVisibility = async (
	{ comment, t }: CommentAction,
	client: AuthedClient = authedClient(),
): Promise<SwitchResult> => {
	const to: CommentVisibility = comment.anonymous ? "public" : "anonymous";
	trackEvent("my_comments_visibility_click", { to });
	try {
		const switched = await patchPlaceComment(
			comment.id,
			{ anonymous: to === "anonymous" },
			client,
		);
		trackEvent("my_comments_visibility_success", { to });
		successToast(
			t(to === "public" ? "myComments.madePublic" : "myComments.madeAnonymous"),
		);
		return { outcome: "switched", comment: switched };
	} catch (error) {
		trackFailure("my_comments_visibility_failure", { to }, error);
		return reportFailure(error, "myComments.visibilityFailed", t);
	}
};

export const askCommentDelete = () => trackEvent("my_comments_delete_click");

export const cancelCommentDelete = () =>
	trackEvent("my_comments_delete_cancel");

export const confirmCommentDelete = async (
	{ comment, t }: CommentAction,
	client: AuthedClient = authedClient(),
): Promise<DeleteResult> => {
	try {
		await deletePlaceComment(comment.id, client);
		trackEvent("my_comments_delete_success");
		successToast(t("myComments.deleted"));
		// The API lowers the place's comment count; refresh the synced copy
		// the map drawers read. Best effort, it handles its own failures.
		void updateSinglePlace(comment.place_id);
		return { outcome: "deleted" };
	} catch (error) {
		trackFailure("my_comments_delete_failure", {}, error);
		return reportFailure(error, "myComments.deleteFailed", t);
	}
};
