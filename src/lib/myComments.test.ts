import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { trackEvent, trackFailure } from "#lib/analytics.js";
import { BadResponseError } from "#lib/apiError.js";
import { authedClient, SessionChangedError } from "#lib/authedApi.js";
import { deletePlaceComment, patchPlaceComment } from "#lib/placeComments.js";
import { session } from "#lib/session.js";
import { updateSinglePlace } from "#lib/sync/places.js";
import { errToast, successToast } from "#lib/utils.js";

import {
	askCommentDelete,
	cancelCommentDelete,
	confirmCommentDelete,
	switchCommentVisibility,
} from "./myComments";

vi.mock("#lib/axios.js", () => ({
	default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
vi.mock("#lib/analytics.js", () => ({
	trackEvent: vi.fn(),
	trackFailure: vi.fn(),
}));
vi.mock("#lib/utils.js", () => ({ errToast: vi.fn(), successToast: vi.fn() }));
vi.mock("#lib/sync/places.js", () => ({ updateSinglePlace: vi.fn() }));
vi.mock("#lib/placeComments.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("#lib/placeComments.js")>()),
	patchPlaceComment: vi.fn(),
	deletePlaceComment: vi.fn(),
}));

const t = (key: string) => `t:${key}`;

const comment = {
	id: 2973,
	place_id: 18722,
	text: "Best burgers in Phuket! Paid in sats",
	anonymous: true,
	created_at: "2026-12-16T11:26:42.514Z",
	updated_at: "2026-12-16T11:26:42.514Z",
};

const apiError = (status: number) => {
	const config = { headers: new AxiosHeaders() };
	return new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null, {
		status,
		statusText: "",
		data: {},
		headers: {},
		config,
	});
};

let client: ReturnType<typeof authedClient>;

beforeEach(async () => {
	// Logout first: it revokes the previous test's token through api.post
	await session.logout();
	localStorage.clear();
	vi.clearAllMocks();
	vi.spyOn(console, "error").mockImplementation(() => {});
	session.login("alice", "tok");
	client = authedClient();
});

describe("switchCommentVisibility", () => {
	it("makes an anonymous comment public, tracking the click and the success", async () => {
		const switched = { ...comment, anonymous: false, user_id: 3 };
		vi.mocked(patchPlaceComment).mockResolvedValue(switched);

		const result = await switchCommentVisibility({ comment, t }, client);

		expect(result).toEqual({ outcome: "switched", comment: switched });
		expect(patchPlaceComment).toHaveBeenCalledWith(
			2973,
			{ anonymous: false },
			client,
		);
		expect(trackEvent).toHaveBeenNthCalledWith(
			1,
			"my_comments_visibility_click",
			{ to: "public" },
		);
		expect(trackEvent).toHaveBeenNthCalledWith(
			2,
			"my_comments_visibility_success",
			{ to: "public" },
		);
		expect(successToast).toHaveBeenCalledWith("t:myComments.madePublic");
	});

	it("makes a public comment anonymous", async () => {
		const isPublic = { ...comment, anonymous: false, user_id: 3 };
		vi.mocked(patchPlaceComment).mockResolvedValue(comment);

		const result = await switchCommentVisibility(
			{ comment: isPublic, t },
			client,
		);

		expect(result).toEqual({ outcome: "switched", comment });
		expect(patchPlaceComment).toHaveBeenCalledWith(
			2973,
			{ anonymous: true },
			client,
		);
		expect(trackEvent).toHaveBeenCalledWith("my_comments_visibility_success", {
			to: "anonymous",
		});
		expect(successToast).toHaveBeenCalledWith("t:myComments.madeAnonymous");
	});

	it("reports a comment that is gone (404)", async () => {
		const error = apiError(404);
		vi.mocked(patchPlaceComment).mockRejectedValue(error);

		const result = await switchCommentVisibility({ comment, t }, client);

		expect(result).toEqual({ outcome: "gone" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_visibility_failure",
			{ to: "public" },
			error,
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.gone");
	});

	it("reports any other failure and keeps the comment", async () => {
		const error = new BadResponseError("not a comment");
		vi.mocked(patchPlaceComment).mockRejectedValue(error);

		const result = await switchCommentVisibility({ comment, t }, client);

		expect(result).toEqual({ outcome: "failed" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_visibility_failure",
			{ to: "public" },
			error,
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.visibilityFailed");
		expect(successToast).not.toHaveBeenCalled();
	});
});

describe("askCommentDelete / cancelCommentDelete", () => {
	it("track the click and the cancel", () => {
		askCommentDelete();
		cancelCommentDelete();
		expect(trackEvent).toHaveBeenNthCalledWith(1, "my_comments_delete_click");
		expect(trackEvent).toHaveBeenNthCalledWith(2, "my_comments_delete_cancel");
	});
});

describe("confirmCommentDelete", () => {
	it("deletes, tracks, toasts and refreshes the place's comment count", async () => {
		vi.mocked(deletePlaceComment).mockResolvedValue(undefined);

		const result = await confirmCommentDelete({ comment, t }, client);

		expect(result).toEqual({ outcome: "deleted" });
		expect(deletePlaceComment).toHaveBeenCalledWith(2973, client);
		expect(trackEvent).toHaveBeenCalledWith("my_comments_delete_success");
		expect(successToast).toHaveBeenCalledWith("t:myComments.deleted");
		expect(updateSinglePlace).toHaveBeenCalledWith(18722);
	});

	it("reports a comment that is already gone (404)", async () => {
		const error = apiError(404);
		vi.mocked(deletePlaceComment).mockRejectedValue(error);

		const result = await confirmCommentDelete({ comment, t }, client);

		expect(result).toEqual({ outcome: "gone" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_delete_failure",
			{},
			error,
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.gone");
	});

	it("reports any other failure", async () => {
		vi.mocked(deletePlaceComment).mockRejectedValue(apiError(500));

		const result = await confirmCommentDelete({ comment, t }, client);

		expect(result).toEqual({ outcome: "failed" });
		expect(errToast).toHaveBeenCalledWith("t:myComments.deleteFailed");
		expect(updateSinglePlace).not.toHaveBeenCalled();
	});

	it("hands trackFailure the session change when the account changed meanwhile", async () => {
		const error = new SessionChangedError();
		vi.mocked(deletePlaceComment).mockRejectedValue(error);

		const result = await confirmCommentDelete({ comment, t }, client);

		// trackFailure stays silent for it (failureStatus → null)
		expect(result).toEqual({ outcome: "failed" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_delete_failure",
			{},
			error,
		);
	});
});
