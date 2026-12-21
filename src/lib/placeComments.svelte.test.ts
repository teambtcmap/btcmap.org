import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import type { FetchPlaceComments } from "./placeComments.svelte";
import { createPlaceComments, newestFirst } from "./placeComments.svelte";
import type { PlaceComment } from "$types/btcmap-api/PlaceComment";

const comment = (id: number): PlaceComment =>
	({
		id,
		text: `comment ${id}`,
		created_at: "2026-01-01T00:00:00Z",
	}) as PlaceComment;

// Every request the module starts, answered when the test says so
type Request = {
	placeId: number;
	signal: AbortSignal;
	answer: (data: unknown) => Promise<void>;
	fail: (error?: unknown) => Promise<void>;
};
const requests: Request[] = [];

// Effects run once the microtasks are done (see commentAuthor.svelte.test.ts)
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

const fetchComments: FetchPlaceComments = (placeId, signal) =>
	new Promise((resolve, reject) => {
		requests.push({
			placeId,
			signal,
			answer: (data) => {
				resolve(data);
				return flush();
			},
			fail: (error = new Error("503")) => {
				reject(error);
				return flush();
			},
		});
	});

beforeEach(() => {
	requests.length = 0;
	vi.spyOn(console, "error").mockImplementation(() => {});
});

// The module as the drawer sets it up, with the place the test changes
async function setup(first: { id?: number; comments?: number }) {
	let place = $state(first);
	let state: ReturnType<typeof createPlaceComments> | undefined;
	const destroy = $effect.root(() => {
		state = createPlaceComments(
			() => place.id,
			() => place.comments,
			fetchComments,
		);
	});
	onTestFinished(destroy);
	await flush();
	if (!state) throw new Error("the module was not set up");
	return {
		state,
		show: (next: { id?: number; comments?: number }) => {
			place = next;
			return flush();
		},
		destroy,
	};
}

describe("newestFirst", () => {
	it("reverses the API's oldest-first order without touching the input", () => {
		const input = [comment(1), comment(2)];
		expect(newestFirst(input).map((c) => c.id)).toEqual([2, 1]);
		expect(input.map((c) => c.id)).toEqual([1, 2]);
	});
});

describe("createPlaceComments", () => {
	it("loads the comments of a place that has some, newest first", async () => {
		const { state } = await setup({ id: 1, comments: 2 });
		expect(state.status).toBe("loading");
		expect(state.empty).toBe(false);
		expect(requests.map((r) => r.placeId)).toEqual([1]);

		await requests[0].answer([comment(10), comment(11)]);
		expect(state.status).toBe("ready");
		expect(state.list.map((c) => c.id)).toEqual([11, 10]);
		expect(state.count).toBe(2);
	});

	it("fetches nothing for a place without comments", async () => {
		const { state } = await setup({ id: 1, comments: 0 });
		expect(requests).toHaveLength(0);
		expect(state.status).toBe("idle");
		expect(state.empty).toBe(true);
	});

	it("does nothing without a place", async () => {
		const { state } = await setup({ id: undefined, comments: 5 });
		expect(requests).toHaveLength(0);
		expect(state.status).toBe("idle");
	});

	it("treats 0 as a place id", async () => {
		await setup({ id: 0, comments: 1 });
		expect(requests.map((r) => r.placeId)).toEqual([0]);
	});

	it("doesn't fetch again for the same place", async () => {
		const { show } = await setup({ id: 1, comments: 2 });
		await requests[0].answer([comment(10)]);
		await show({ id: 1, comments: 3 });
		expect(requests).toHaveLength(1);
	});

	it("drops a late answer for the place left behind", async () => {
		const { state, show } = await setup({ id: 1, comments: 2 });
		await show({ id: 2, comments: 1 });
		expect(requests[0].signal.aborted).toBe(true);

		await requests[1].answer([comment(20)]);
		await requests[0].answer([comment(10), comment(11)]);
		expect(state.list.map((c) => c.id)).toEqual([20]);
		expect(state.status).toBe("ready");
	});

	it("keeps loading when the replaced request fails late", async () => {
		const { state, show } = await setup({ id: 1, comments: 2 });
		await show({ id: 2, comments: 1 });
		await requests[0].fail();
		expect(state.status).toBe("loading");
	});

	it("clears the list when the next place has none, and ignores the old answer", async () => {
		const { state, show } = await setup({ id: 1, comments: 2 });
		await show({ id: 2, comments: 0 });
		expect(requests[0].signal.aborted).toBe(true);
		expect(state.status).toBe("idle");

		await requests[0].answer([comment(10)]);
		expect(state.list).toEqual([]);
		expect(state.empty).toBe(true);
	});

	it("fails on an answer that isn't a list", async () => {
		const { state } = await setup({ id: 1, comments: 2 });
		await requests[0].answer({ error: "nope" });
		expect(state.status).toBe("failed");
		expect(state.list).toEqual([]);
		expect(state.empty).toBe(false);
	});

	it("fails on a request error and keeps the record's count", async () => {
		const { state } = await setup({ id: 1, comments: 2 });
		await requests[0].fail();
		expect(state.status).toBe("failed");
		expect(state.count).toBe(2);
	});

	it("keeps a first comment posted from here while the record still says 0", async () => {
		const { state, show } = await setup({ id: 1, comments: 0 });
		state.added();
		await flush();
		await requests[0].answer([comment(10)]);
		expect(state.list.map((c) => c.id)).toEqual([10]);
		// The record is stale; the chip follows the list
		expect(state.count).toBe(1);

		// Anything that re-runs the sync for the same place keeps it
		await show({ id: 1, comments: 0 });
		expect(state.list.map((c) => c.id)).toEqual([10]);
	});

	it("only keeps it for the place it was posted on", async () => {
		const { state, show } = await setup({ id: 1, comments: 0 });
		state.added();
		await flush();
		await requests[0].answer([comment(10)]);

		await show({ id: 2, comments: 0 });
		expect(state.list).toEqual([]);
		// Back on the first place, its record (still 0) wins again
		await show({ id: 1, comments: 0 });
		expect(state.list).toEqual([]);
	});

	it("refetches after a comment on a place that already had some", async () => {
		const { state } = await setup({ id: 1, comments: 1 });
		await requests[0].answer([comment(10)]);
		state.added();
		await flush();
		await requests[1].answer([comment(10), comment(11)]);
		expect(state.list.map((c) => c.id)).toEqual([11, 10]);
		expect(state.count).toBe(2);
	});

	it("never counts below the record", async () => {
		const { state } = await setup({ id: 1, comments: 4 });
		await requests[0].answer([comment(10)]);
		expect(state.count).toBe(4);
	});

	it("counts the record, not the old list, for the next place while it loads", async () => {
		const { state, show } = await setup({ id: 1, comments: 1 });
		await requests[0].answer([comment(10), comment(11), comment(12)]);
		expect(state.count).toBe(3);
		await show({ id: 2, comments: 1 });
		expect(state.count).toBe(1);
	});

	it("aborts the request in flight when torn down", async () => {
		const { destroy } = await setup({ id: 1, comments: 2 });
		destroy();
		expect(requests[0].signal.aborted).toBe(true);
	});
});
