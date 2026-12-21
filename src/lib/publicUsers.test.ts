import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_BASE } from "#lib/api-base.js";
import api from "#lib/axios.js";

import {
	authorName,
	commentAuthor,
	getPublicUser,
	resetPublicUserCache,
	userAvatarUrl,
} from "./publicUsers";

vi.mock("#lib/axios.js", () => ({ default: { get: vi.fn() } }));

const alice = { id: 124, name: "alice", display_name: null };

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

beforeEach(() => {
	vi.clearAllMocks();
	resetPublicUserCache();
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("getPublicUser", () => {
	it("asks the API once per user, also while the first answer is on its way", async () => {
		vi.mocked(api.get).mockResolvedValue({ data: alice });

		const [first, second] = await Promise.all([
			getPublicUser(124),
			getPublicUser(124),
		]);
		const third = await getPublicUser(124);

		expect(api.get).toHaveBeenCalledTimes(1);
		expect(api.get).toHaveBeenCalledWith(`${API_BASE}/v4/users/124`);
		expect([first, second, third]).toEqual([alice, alice, alice]);
	});

	it("answers null for a user that's gone (404), and doesn't ask again", async () => {
		vi.mocked(api.get).mockRejectedValue(apiError(404));

		expect(await getPublicUser(7)).toBeNull();
		expect(await getPublicUser(7)).toBeNull();
		expect(api.get).toHaveBeenCalledTimes(1);
	});

	it("rejects on any other failure, and asks again next time", async () => {
		vi.mocked(api.get)
			.mockRejectedValueOnce(apiError(503))
			.mockResolvedValueOnce({ data: alice });

		await expect(getPublicUser(124)).rejects.toThrow();
		expect(await getPublicUser(124)).toEqual(alice);
		expect(api.get).toHaveBeenCalledTimes(2);
	});

	it("rejects a response that isn't a user, and asks again next time", async () => {
		vi.mocked(api.get)
			.mockResolvedValueOnce({ data: "<html>" })
			.mockResolvedValueOnce({ data: alice });

		await expect(getPublicUser(124)).rejects.toThrow("unexpected response");
		expect(await getPublicUser(124)).toEqual(alice);
	});
});

describe("authorName", () => {
	it("prefers the display name", () => {
		expect(authorName({ ...alice, display_name: "Alice B." })).toBe("Alice B.");
	});

	it("falls back to the username when the display name is unset or blank", () => {
		expect(authorName(alice)).toBe("alice");
		expect(authorName({ ...alice, display_name: "  " })).toBe("alice");
	});
});

describe("commentAuthor", () => {
	it("names the author once their profile is known", () => {
		expect(commentAuthor(124, alice)).toEqual({ kind: "user", user: alice });
	});

	it("waits while the lookup runs", () => {
		expect(commentAuthor(124, undefined)).toEqual({ kind: "pending" });
	});

	it("reads a comment posted without a name as anonymous", () => {
		expect(commentAuthor(undefined, undefined)).toEqual({ kind: "anonymous" });
	});

	it("reads a comment whose author is gone (404) as anonymous", () => {
		expect(commentAuthor(7, null)).toEqual({ kind: "anonymous" });
	});

	// The author may well exist: calling them anonymous would be wrong
	it("names no one when the lookup failed", () => {
		expect(commentAuthor(124, "failed")).toEqual({ kind: "unknown" });
	});

	it("waits on an answer about another user, as after the drawer switched places", () => {
		expect(commentAuthor(125, alice)).toEqual({ kind: "pending" });
	});
});

describe("userAvatarUrl", () => {
	it("asks for the avatar at the given size", () => {
		expect(userAvatarUrl(124, 40)).toBe(
			`${API_BASE}/v4/users/124/avatar?w=40&h=40`,
		);
	});
});
