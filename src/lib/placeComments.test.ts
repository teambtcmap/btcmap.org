import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_BASE } from "#lib/api-base.js";
import { BadResponseError } from "#lib/apiError.js";
import { session } from "#lib/session.js";

import { fetchCommentQuote, postPlaceComment } from "./placeComments";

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

	it("leaves `anonymous` out, so the API keeps the comment anonymous", async () => {
		const { default: api } = await import("#lib/axios.js");
		vi.mocked(api.post).mockResolvedValue({ data: ordered });
		session.login("alice", "tok");

		await postPlaceComment(args, { timeout: 30000 });

		expect(vi.mocked(api.post).mock.calls[0][1]).not.toHaveProperty(
			"anonymous",
		);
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
