import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { trackEvent, trackFailure } from "#lib/analytics.js";
import { API_BASE } from "#lib/api-base.js";
import { BadResponseError } from "#lib/apiError.js";
import { authedClient } from "#lib/authedApi.js";
import { session } from "#lib/session.js";
import { updateSinglePlace } from "#lib/sync/places.js";
import { errToast, successToast } from "#lib/utils.js";

import {
	askCommentDelete,
	confirmCommentDelete,
	fetchMyComments,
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

beforeEach(async () => {
	// Logout first: it revokes the previous test's token through api.post
	await session.logout();
	localStorage.clear();
	vi.clearAllMocks();
	vi.spyOn(console, "error").mockImplementation(() => {});
	session.login("alice", "tok");
});

describe("fetchMyComments", () => {
	it("lists the user's comments newest first, by when they were posted", async () => {
		const { default: api } = await import("#lib/axios.js");
		const older = {
			...comment,
			id: 2900,
			created_at: "2026-12-01T10:00:00.000Z",
			// Switching visibility bumps updated_at: the API's order (oldest
			// edit first) would put this one last
			updated_at: "2026-12-16T12:00:00.000Z",
		};
		vi.mocked(api.get).mockResolvedValue({ data: [comment, older] });

		const listed = await fetchMyComments(authedClient("tok"));

		expect(listed.map((c) => c.id)).toEqual([2973, 2900]);
		expect(api.get).toHaveBeenCalledWith(`${API_BASE}/v4/users/me/comments`, {
			headers: { Authorization: "Bearer tok" },
		});
	});

	it("orders by created_at, not by the API's updated_at order", async () => {
		const { default: api } = await import("#lib/axios.js");
		const newer = {
			...comment,
			id: 3000,
			created_at: "2026-12-17T09:00:00.000Z",
			updated_at: "2026-12-17T09:00:00.000Z",
		};
		const edited = { ...comment, updated_at: "2026-12-18T09:00:00.000Z" };
		vi.mocked(api.get).mockResolvedValue({ data: [newer, edited] });

		const listed = await fetchMyComments(authedClient("tok"));

		expect(listed.map((c) => c.id)).toEqual([3000, 2973]);
	});

	it("drops malformed and deleted items", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.get).mockResolvedValue({
			data: [
				comment,
				{ ...comment, id: "x" },
				{ ...comment, id: 1, anonymous: "yes" },
				{ ...comment, id: 2, deleted_at: "2026-12-16T12:00:00.000Z" },
				null,
			],
		});

		const listed = await fetchMyComments(authedClient("tok"));

		expect(listed.map((c) => c.id)).toEqual([2973]);
	});

	it("throws on a response that isn't a list", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.get).mockResolvedValue({ data: "<html>" });

		await expect(fetchMyComments(authedClient("tok"))).rejects.toBeInstanceOf(
			BadResponseError,
		);
	});
});

describe("switchCommentVisibility", () => {
	it("makes an anonymous comment public, tracking the click and the success", async () => {
		const { default: api } = await import("#lib/axios.js");
		const switched = { ...comment, anonymous: false, user_id: 3 };
		vi.mocked(api.patch).mockResolvedValue({ data: switched });

		const result = await switchCommentVisibility({ comment, t });

		expect(result).toEqual({ outcome: "switched", comment: switched });
		expect(api.patch).toHaveBeenCalledWith(
			`${API_BASE}/v4/place-comments/2973`,
			{ anonymous: false },
			expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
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
		const { default: api } = await import("#lib/axios.js");
		const isPublic = { ...comment, anonymous: false, user_id: 3 };
		vi.mocked(api.patch).mockResolvedValue({ data: comment });

		const result = await switchCommentVisibility({ comment: isPublic, t });

		expect(result).toEqual({ outcome: "switched", comment });
		expect(api.patch).toHaveBeenCalledWith(
			`${API_BASE}/v4/place-comments/2973`,
			{ anonymous: true },
			expect.anything(),
		);
		expect(trackEvent).toHaveBeenCalledWith("my_comments_visibility_success", {
			to: "anonymous",
		});
		expect(successToast).toHaveBeenCalledWith("t:myComments.madeAnonymous");
	});

	it("reports a comment that is gone (404)", async () => {
		const { default: api } = await import("#lib/axios.js");
		const error = apiError(404);
		vi.mocked(api.patch).mockRejectedValue(error);

		const result = await switchCommentVisibility({ comment, t });

		expect(result).toEqual({ outcome: "gone" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_visibility_failure",
			{ to: "public" },
			error,
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.gone");
	});

	it("reports any other failure and keeps the comment", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.patch).mockRejectedValue(apiError(500));

		const result = await switchCommentVisibility({ comment, t });

		expect(result).toEqual({ outcome: "failed" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_visibility_failure",
			{ to: "public" },
			expect.any(AxiosError),
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.visibilityFailed");
		expect(successToast).not.toHaveBeenCalled();
	});

	it("fails on an answer that isn't a comment", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.patch).mockResolvedValue({ data: {} });

		const result = await switchCommentVisibility({ comment, t });

		expect(result).toEqual({ outcome: "failed" });
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_visibility_failure",
			{ to: "public" },
			expect.any(BadResponseError),
		);
	});
});

describe("askCommentDelete", () => {
	it("tracks the click", () => {
		askCommentDelete();
		expect(trackEvent).toHaveBeenCalledWith("my_comments_delete_click");
	});
});

describe("confirmCommentDelete", () => {
	it("deletes, tracks, toasts and refreshes the place's comment count", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.delete).mockResolvedValue({
			data: { ...comment, deleted_at: "2026-12-16T12:00:00.000Z" },
		});

		expect(await confirmCommentDelete({ comment, t })).toBe("deleted");
		expect(api.delete).toHaveBeenCalledWith(
			`${API_BASE}/v4/place-comments/2973`,
			expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
		);
		expect(trackEvent).toHaveBeenCalledWith("my_comments_delete_success");
		expect(successToast).toHaveBeenCalledWith("t:myComments.deleted");
		expect(updateSinglePlace).toHaveBeenCalledWith(18722);
	});

	it("reports a comment that is already gone (404)", async () => {
		const { default: api } = await import("#lib/axios.js");
		const error = apiError(404);
		vi.mocked(api.delete).mockRejectedValue(error);

		expect(await confirmCommentDelete({ comment, t })).toBe("gone");
		expect(trackFailure).toHaveBeenCalledWith(
			"my_comments_delete_failure",
			{},
			error,
		);
		expect(errToast).toHaveBeenCalledWith("t:myComments.gone");
	});

	it("reports any other failure", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.delete).mockRejectedValue(apiError(500));

		expect(await confirmCommentDelete({ comment, t })).toBe("failed");
		expect(errToast).toHaveBeenCalledWith("t:myComments.deleteFailed");
		expect(updateSinglePlace).not.toHaveBeenCalled();
	});

	it("fails without sending once signed out", async () => {
		const { default: api } = await import("#lib/axios.js");
		await session.logout();
		vi.clearAllMocks();

		expect(await confirmCommentDelete({ comment, t })).toBe("failed");
		expect(api.delete).not.toHaveBeenCalled();
		expect(errToast).toHaveBeenCalledWith("t:myComments.deleteFailed");
	});
});
