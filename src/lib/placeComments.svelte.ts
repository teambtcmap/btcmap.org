import axios from "axios";
import { untrack } from "svelte";

import { API_BASE } from "#lib/api-base.js";
import type { Place } from "#lib/types.js";

import type { PlaceComment } from "$types/btcmap-api/PlaceComment";

// The API returns comments oldest first; every surface shows the newest first
export const newestFirst = (comments: readonly PlaceComment[]) =>
	[...comments].reverse();

// The raw answer of GET /v4/places/{id}/comments: checked by the module, so a
// test (or another transport) hands back whatever the wire gave it
export type FetchPlaceComments = (
	placeId: Place["id"],
	signal: AbortSignal,
) => Promise<unknown>;

// Non-retrying, fast-failing: the drawer would rather show an error than wait
const fastApi = axios.create({ timeout: 5000 });

const fetchFromApi: FetchPlaceComments = async (placeId, signal) =>
	(await fastApi.get(`${API_BASE}/v4/places/${placeId}/comments`, { signal }))
		.data;

export type PlaceCommentsStatus = "idle" | "loading" | "failed" | "ready";

// A place's comments as the map and area drawers show them (#1793): fetched
// when the place on screen changes, dropped when it has none, refetched after
// a comment is posted from here.
//
// The drawer's place is a snapshot that nothing refreshes after a paid comment
// (`updateSinglePlace` only updates `$places`), so for a place that had none
// its record still says 0. The module remembers the place a comment was just
// posted on, so that 0 doesn't wipe the list it fetched.
//
// Call it while the component is set up: the fetch runs in an $effect.pre, so
// the loading state is there from the first paint.
export const createPlaceComments = (
	placeId: () => Place["id"] | null | undefined,
	recordCount: () => Place["comments"] | null | undefined,
	fetchComments: FetchPlaceComments = fetchFromApi,
) => {
	let comments = $state<PlaceComment[]>([]);
	let status = $state<PlaceCommentsStatus>("idle");
	// The place `comments` was fetched for: lifts the count past a stale record
	let loadedFor = $state<Place["id"] | null>(null);
	// Plain variables: the effect reads them, but writing them must not re-run it
	let lastFetchedId: Place["id"] | null = null;
	let addedForId: Place["id"] | null = null;
	let controller: AbortController | null = null;

	const clear = () => {
		controller?.abort();
		controller = null;
		comments = [];
		status = "idle";
		lastFetchedId = null;
		loadedFor = null;
	};

	const load = async (id: Place["id"]) => {
		controller?.abort();
		const mine = new AbortController();
		controller = mine;
		status = "loading";
		lastFetchedId = id;
		loadedFor = null;

		try {
			const data = await fetchComments(id, mine.signal);
			// A request that was replaced or cancelled answers for nobody
			if (controller !== mine) return;
			if (Array.isArray(data)) {
				comments = data;
				loadedFor = id;
				status = "ready";
			} else {
				comments = [];
				status = "failed";
			}
		} catch (err) {
			if (controller !== mine || axios.isCancel(err)) return;
			console.error("Error fetching comments:", err);
			status = "failed";
		} finally {
			if (controller === mine) controller = null;
		}
	};

	$effect.pre(() => {
		const id = placeId();
		const count = recordCount() || 0;
		if (addedForId !== null && addedForId !== id) addedForId = null;
		if (id === null || id === undefined) return;
		if (count > 0) {
			if (id !== lastFetchedId) untrack(() => load(id));
		} else if (addedForId !== id) {
			// Skip the fetch: the place has none. A request still in flight for
			// the previous place must not repopulate the list.
			clear();
		}
	});

	$effect(() => () => controller?.abort());

	const list = $derived(newestFirst(comments));
	// The record's count, lifted to the loaded list (the record is stale after a
	// comment posted from here) but never below it, so a failed or partial
	// fetch can't shrink it
	const count = $derived.by(() => {
		const record = recordCount() || 0;
		return loadedFor !== null && loadedFor === placeId()
			? Math.max(record, comments.length)
			: record;
	});

	return {
		get list() {
			return list;
		},
		get status() {
			return status;
		},
		get count() {
			return count;
		},
		// Nothing to show, and nothing on its way
		get empty() {
			return (status === "idle" || status === "ready") && comments.length === 0;
		},
		// A comment was published for the place on screen: show it without a reload
		added() {
			const id = untrack(placeId);
			if (id === null || id === undefined) return;
			addedForId = id;
			load(id);
		},
	};
};
