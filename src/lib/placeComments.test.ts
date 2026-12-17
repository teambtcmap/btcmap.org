import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_BASE } from "#lib/api-base.js";
import { BadResponseError } from "#lib/apiError.js";
import { authedClient } from "#lib/authedApi.js";
import { session } from "#lib/session.js";

import {
	commentArgs,
	deletePlaceComment,
	fetchCommentQuote,
	fetchMyComments,
	patchPlaceComment,
	postPlaceComment,
} from "./placeComments";

vi.mock("#lib/axios.js", () => ({
	default: {
		get: vi.fn(),
		post: vi.fn(),
		patch: vi.fn(),
		delete: vi.fn(),
	},
}));

vi.mock("axios", async (importOriginal) => {
	const actual = await importOriginal<typeof import("axios")>();
	return {
		...actual,
		default: { ...actual.default, get: vi.fn(), post: vi.fn() },
	};
});

const COMMENTS_URL = `${API_BASE}/v4/place-comments`;
const QUOTE_URL = `${API_BASE}/v4/place-comments/quote`;
const args = { place_id: "20423", comment: "Paid in sats" };
const ordered = { invoice_id: "uuid-1", invoice: "lnbc1..." };

beforeEach(async () => {
	// Logout first: it revokes the previous test's token through api.post
	await session.logout();
	localStorage.clear();
	vi.clearAllMocks();
});

describe("commentArgs", () => {
	const draft = { placeId: "20423", text: "  Paid in sats  " };
	const me = { id: 3, roles: [], publicName: "alice" };

	it("leaves `anonymous` out without a confirmed user, whatever the box says", () => {
		// Signed out, or a token the API no longer takes: it sees no user, so a
		// comment ordered public would be stored public with no author
		for (const postAsMe of [false, true]) {
			expect(commentArgs({ ...draft, me: null, postAsMe })).toEqual({
				place_id: "20423",
				comment: "Paid in sats",
			});
		}
	});

	it("posts a confirmed user's comment anonymously unless they opt in", () => {
		expect(commentArgs({ ...draft, me, postAsMe: false })).toEqual({
			place_id: "20423",
			comment: "Paid in sats",
			anonymous: true,
		});
		expect(commentArgs({ ...draft, me, postAsMe: true })).toEqual({
			place_id: "20423",
			comment: "Paid in sats",
			anonymous: false,
		});
	});
});

describe("postPlaceComment", () => {
	it("sends the signed-in user's Bearer, so the API links the comment to the account", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.post).mockResolvedValue({ data: ordered });
		session.login("alice", "tok");
		const signal = new AbortController().signal;

		const res = await postPlaceComment(args, { signal, timeout: 30000 });

		expect(res).toEqual(ordered);
		expect(api.post).toHaveBeenCalledWith(COMMENTS_URL, args, {
			signal,
			timeout: 30000,
			headers: { Authorization: "Bearer tok" },
			"axios-retry": { retries: 0 },
		});
		expect(axios.post).not.toHaveBeenCalled();
	});

	it("sends the author's choice as given", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.post).mockResolvedValue({ data: ordered });
		session.login("alice", "tok");

		await postPlaceComment({ ...args, anonymous: false }, { timeout: 30000 });

		expect(vi.mocked(api.post).mock.calls[0][1]).toEqual({
			...args,
			anonymous: false,
		});
	});

	it("posts without a Bearer when signed out", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(axios.post).mockResolvedValue({ data: ordered });

		const res = await postPlaceComment(args, { timeout: 30000 });

		expect(res).toEqual(ordered);
		expect(axios.post).toHaveBeenCalledWith(COMMENTS_URL, args, {
			timeout: 30000,
		});
		expect(api.post).not.toHaveBeenCalled();
	});
});

describe("fetchCommentQuote", () => {
	it("asks with the signed-in user's Bearer, so an admin gets the admin price", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.get).mockResolvedValue({
			data: { quote_sat: 1, admin_quote_sat: 1 },
		});
		session.login("alice", "tok");

		expect(await fetchCommentQuote()).toBe(1);
		expect(api.get).toHaveBeenCalledWith(QUOTE_URL, {
			headers: { Authorization: "Bearer tok" },
		});
		expect(axios.get).not.toHaveBeenCalled();
	});

	it("asks without a Bearer when signed out", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(axios.get).mockResolvedValue({
			data: { quote_sat: 500, admin_quote_sat: 1 },
		});

		expect(await fetchCommentQuote()).toBe(500);
		expect(axios.get).toHaveBeenCalledWith(QUOTE_URL, undefined);
		expect(api.get).not.toHaveBeenCalled();
	});

	it("throws on an answer without a price", async () => {
		vi.mocked(axios.get).mockResolvedValue({ data: "<html>" });

		await expect(fetchCommentQuote()).rejects.toBeInstanceOf(BadResponseError);
	});
});

const comment = {
	id: 2973,
	place_id: 18722,
	text: "Best burgers in Phuket! Paid in sats",
	anonymous: true,
	created_at: "2026-12-16T11:26:42.514Z",
	updated_at: "2026-12-16T11:26:42.514Z",
};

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
		vi.mocked(api.get).mockResolvedValue({ data: [older, comment] });

		const listed = await fetchMyComments(authedClient("tok"));

		expect(listed.map((c) => c.id)).toEqual([2973, 2900]);
		expect(api.get).toHaveBeenCalledWith(`${API_BASE}/v4/users/me/comments`, {
			headers: { Authorization: "Bearer tok" },
		});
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

describe("patchPlaceComment", () => {
	it("sends the change and answers the updated comment", async () => {
		const { default: api } = await import("#lib/axios.js");
		const switched = { ...comment, anonymous: false, user_id: 3 };
		vi.mocked(api.patch).mockResolvedValue({ data: switched });

		const updated = await patchPlaceComment(
			2973,
			{ anonymous: false },
			authedClient("tok"),
		);

		expect(updated).toEqual(switched);
		expect(api.patch).toHaveBeenCalledWith(
			`${COMMENTS_URL}/2973`,
			{ anonymous: false },
			expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
		);
	});

	it("throws on an answer that isn't a comment", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.patch).mockResolvedValue({ data: {} });

		await expect(
			patchPlaceComment(2973, { anonymous: false }, authedClient("tok")),
		).rejects.toBeInstanceOf(BadResponseError);
	});
});

describe("deletePlaceComment", () => {
	it("deletes the comment as the signed-in user", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.delete).mockResolvedValue({ data: {} });

		await deletePlaceComment(2973, authedClient("tok"));

		expect(api.delete).toHaveBeenCalledWith(
			`${COMMENTS_URL}/2973`,
			expect.objectContaining({ headers: { Authorization: "Bearer tok" } }),
		);
	});
});
