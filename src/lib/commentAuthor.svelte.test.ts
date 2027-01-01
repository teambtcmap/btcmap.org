import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { getPublicUser } from "#lib/publicUsers.js";

import { createCommentAuthor } from "./commentAuthor.svelte";
import type { PublicUser } from "$types/btcmap-api/PublicUser";

vi.mock("#lib/publicUsers.js", async (importOriginal) => ({
	...(await importOriginal<typeof import("#lib/publicUsers.js")>()),
	getPublicUser: vi.fn(),
}));

const alice: PublicUser = { id: 124, name: "alice", display_name: null };
const bob: PublicUser = { id: 125, name: "bob", display_name: "Bob" };

// Every lookup the helper starts, settled when the test says so
const lookups: {
	id: PublicUser["id"];
	answer: (user: PublicUser | null) => Promise<void>;
	fail: () => Promise<void>;
}[] = [];

// Effects run once the microtasks are done (see countryNames.svelte.test.ts)
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

beforeEach(() => {
	lookups.length = 0;
	vi.mocked(getPublicUser).mockImplementation(
		(id) =>
			new Promise((resolve, reject) => {
				lookups.push({
					id,
					answer: (user) => {
						resolve(user);
						return flush();
					},
					fail: () => {
						reject(new Error("503"));
						return flush();
					},
				});
			}),
	);
});

// The helper as a comment card sets it up, with the author the test changes
async function setup(first: PublicUser["id"] | undefined) {
	let authorId = $state(first);
	let author: ReturnType<typeof createCommentAuthor> | undefined;
	const destroy = $effect.root(() => {
		author = createCommentAuthor(() => authorId);
	});
	onTestFinished(destroy);
	await flush();
	if (!author) throw new Error("the helper was not set up");
	return {
		author,
		setAuthor: (next: PublicUser["id"] | undefined) => {
			authorId = next;
			return flush();
		},
	};
}

describe("createCommentAuthor", () => {
	it("is pending while the author is looked up, then names them", async () => {
		const { author } = await setup(124);
		expect(lookups.map((l) => l.id)).toEqual([124]);
		expect(author.current).toEqual({ kind: "pending" });

		await lookups[0].answer(alice);
		expect(author.current).toEqual({ kind: "user", user: alice });
	});

	it("reads a comment without an author as anonymous, without a lookup", async () => {
		const { author } = await setup(undefined);
		expect(lookups).toHaveLength(0);
		expect(author.current).toEqual({ kind: "anonymous" });
	});

	it("reads a gone author (404) as anonymous", async () => {
		const { author } = await setup(7);
		await lookups[0].answer(null);
		expect(author.current).toEqual({ kind: "anonymous" });
	});

	it("names no one when the lookup failed", async () => {
		const { author } = await setup(124);
		await lookups[0].fail();
		expect(author.current).toEqual({ kind: "unknown" });
	});

	it("starts over when the card switches authors, and drops the late answer", async () => {
		const { author, setAuthor } = await setup(124);
		await lookups[0].answer(alice);

		await setAuthor(125);
		expect(author.current).toEqual({ kind: "pending" });
		expect(lookups.map((l) => l.id)).toEqual([124, 125]);

		await setAuthor(126);
		await lookups[1].answer(bob);
		expect(author.current).toEqual({ kind: "pending" });
	});
});
