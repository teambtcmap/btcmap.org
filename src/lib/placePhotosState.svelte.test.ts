import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { trackEvent } from "#lib/analytics.js";

import type { PhotoUrl } from "./placePhotosState.svelte";
import { createPlacePhotos } from "./placePhotosState.svelte";
import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

vi.mock("#lib/analytics.js", () => ({ trackEvent: vi.fn() }));

const photo = (id: number, placeId = 1): PlaceImage => ({
	id,
	place_id: placeId,
	type: "user",
	width: 800,
	height: 600,
	size_bytes: 1000,
	created_at: "2026-01-01T00:00:00Z",
});

// Every fetch the module starts, answered when the test says so
type Request = {
	placeId: number;
	answer: (list: PlaceImage[]) => Promise<void>;
	fail: () => Promise<void>;
};
const requests: Request[] = [];

// Effects run once the microtasks are done (see commentAuthor.svelte.test.ts)
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

const fetchPhotos = (placeId: number) =>
	new Promise<PlaceImage[]>((resolve, reject) => {
		requests.push({
			placeId,
			answer: (list) => {
				resolve(list);
				return flush();
			},
			fail: () => {
				reject(new Error("503"));
				return flush();
			},
		});
	});

// The address bar: the ?photo= the page opened with, and every write since
let search = "";
const written: (number | null)[] = [];
const url: PhotoUrl = {
	search: () => search,
	setPhoto: (id) => {
		written.push(id);
	},
};

beforeEach(() => {
	requests.length = 0;
	written.length = 0;
	search = "";
	vi.mocked(trackEvent).mockClear();
	vi.spyOn(console, "error").mockImplementation(() => {});
});

async function setup(first: number, initial?: PlaceImage[] | null) {
	let placeId = $state(first);
	let initialPhotos = $state(initial);
	let gallery: ReturnType<typeof createPlacePhotos> | undefined;
	const destroy = $effect.root(() => {
		gallery = createPlacePhotos({
			placeId: () => placeId,
			initialPhotos: () => initialPhotos,
			source: () => "map_drawer",
			fetchPhotos,
			url,
		});
	});
	onTestFinished(destroy);
	await flush();
	if (!gallery) throw new Error("the module was not set up");
	return {
		gallery,
		show: (id: number) => {
			placeId = id;
			return flush();
		},
		refreshInitial: (list: PlaceImage[] | null) => {
			initialPhotos = list;
			return flush();
		},
	};
}

describe("createPlacePhotos: loading", () => {
	it("fetches the photos when the page didn't bring them", async () => {
		const { gallery } = await setup(1);
		expect(gallery.photos).toBeUndefined();
		expect(gallery.showing).toBe(false);
		await requests[0].answer([photo(10)]);
		expect(gallery.photos?.map((p) => p.id)).toEqual([10]);
		expect(gallery.showing).toBe(true);
	});

	it("uses the page's photos without a fetch", async () => {
		const { gallery } = await setup(1, [photo(10)]);
		expect(requests).toHaveLength(0);
		expect(gallery.photos?.map((p) => p.id)).toEqual([10]);
	});

	it("hides the photos after a failed load", async () => {
		const { gallery } = await setup(1);
		await requests[0].fail();
		expect(gallery.loadFailed).toBe(true);
		expect(gallery.photos).toEqual([]);
		expect(gallery.showing).toBe(false);
	});

	it("drops a late answer, or a late failure, for the place left behind", async () => {
		const { gallery, show } = await setup(1);
		await show(2);
		await requests[1].answer([photo(20, 2)]);
		await requests[0].answer([photo(10)]);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);
		await requests[0].fail();
		expect(gallery.loadFailed).toBe(false);
	});

	it("keeps an open viewer when the page's data is refreshed", async () => {
		const { gallery, refreshInitial } = await setup(1, [photo(10)]);
		gallery.open(0);
		await refreshInitial([photo(10), photo(11)]);
		expect(gallery.viewerIndex).toBe(0);
	});
});

describe("createPlacePhotos: viewer and ?photo=", () => {
	it("opens the viewer and mirrors the photo in the URL", async () => {
		const { gallery } = await setup(1, [photo(10), photo(11)]);
		gallery.open(1, "all");
		expect(gallery.viewerIndex).toBe(1);
		expect(written).toEqual([11]);
		expect(trackEvent).toHaveBeenCalledWith("place_photo_open", {
			source: "map_drawer",
			index: 1,
			via: "all",
		});
		gallery.shown(0);
		expect(written).toEqual([11, 10]);
	});

	it("opens a ?photo= deep link once the photos are in", async () => {
		search = "?photo=11";
		const { gallery } = await setup(1);
		await requests[0].answer([photo(10), photo(11)]);
		expect(gallery.viewerIndex).toBe(1);
	});

	it("drops a ?photo= that isn't one of the place's photos", async () => {
		search = "?photo=99";
		const { gallery } = await setup(1, [photo(10)]);
		expect(gallery.viewerIndex).toBeNull();
		expect(written).toEqual([null]);
	});

	it("tells the closer how the viewer was opened", async () => {
		const { gallery } = await setup(1, [photo(10)]);
		gallery.open(0, "all");
		expect(gallery.close()).toBe("all");
		expect(gallery.viewerIndex).toBeNull();
		expect(written.at(-1)).toBeNull();
	});

	it("ignores a late close after a place switch reset the viewer", async () => {
		const { gallery, show } = await setup(1, [photo(10)]);
		gallery.open(0);
		await show(2);
		expect(gallery.viewerIndex).toBeNull();
		expect(gallery.close()).toBeNull();
	});

	it("drops a deleted photo and closes the viewer", async () => {
		const { gallery } = await setup(1, [photo(10), photo(11)]);
		gallery.open(0);
		expect(gallery.deleted(10)).toBe(true);
		expect(gallery.photos?.map((p) => p.id)).toEqual([11]);
		expect(gallery.viewerIndex).toBeNull();
	});

	it("ignores a delete that lands after a place switch", async () => {
		const { gallery, show } = await setup(1);
		await requests[0].answer([photo(10)]);
		gallery.open(0);
		await show(2);
		await requests[1].answer([photo(20, 2)]);
		expect(gallery.deleted(10)).toBe(false);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);
	});

	it("gives the lead back when the last photo is deleted", async () => {
		const { gallery } = await setup(1, [photo(10)]);
		gallery.open(0);
		gallery.deleted(10);
		expect(gallery.showing).toBe(false);
	});
});

describe("createPlacePhotos: uploads", () => {
	it("shows a pending upload's tile on a place without photos", async () => {
		const { gallery } = await setup(1, []);
		expect(gallery.showing).toBe(false);
		expect(gallery.startUpload(2)).toBe(1);
		expect(gallery.uploading).toBe(2);
		expect(gallery.showing).toBe(true);
		gallery.uploadSettled();
		gallery.uploadSettled();
		expect(gallery.uploading).toBe(0);
	});

	it("puts stored photos where the API will list them and closes the viewer", async () => {
		const arranged = { ...photo(10), position: 0 };
		const { gallery } = await setup(1, [arranged, photo(11)]);
		gallery.open(1);
		const id = gallery.startUpload(1);
		gallery.uploadSettled();
		expect(gallery.uploaded(id, [photo(12)])).toBe(true);
		expect(gallery.photos?.map((p) => p.id)).toEqual([10, 12, 11]);
		expect(gallery.viewerIndex).toBeNull();
	});

	it("keeps an upload for the place it was picked on", async () => {
		const { gallery, show } = await setup(1);
		await requests[0].answer([photo(10)]);
		const id = gallery.startUpload(1);
		await show(2);
		await requests[1].answer([photo(20, 2)]);
		gallery.uploadSettled();
		expect(gallery.uploaded(id, [photo(12)])).toBe(false);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);
	});

	it("undo closes the viewer and removes what the API deleted", async () => {
		const { gallery } = await setup(1, [photo(10), photo(11), photo(12)]);
		gallery.open(0);
		gallery.undoing(1);
		expect(gallery.viewerIndex).toBeNull();
		gallery.undone(1, [10, 11]);
		expect(gallery.photos?.map((p) => p.id)).toEqual([12]);
	});

	it("undo for a place left behind touches nothing on screen", async () => {
		const { gallery, show } = await setup(1);
		await requests[0].answer([photo(10)]);
		await show(2);
		await requests[1].answer([photo(20, 2)]);
		gallery.open(0);
		gallery.undoing(1);
		gallery.undone(1, [20]);
		expect(gallery.viewerIndex).toBe(0);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);
	});
});

describe("createPlacePhotos: reorder", () => {
	it("closes the reorder dialog on a place switch", async () => {
		const { gallery, show } = await setup(1, [photo(10), photo(11)]);
		gallery.reorderOpen = true;
		await show(2);
		expect(gallery.reorderOpen).toBe(false);
	});

	it("takes a saved order only for the place on screen", async () => {
		const { gallery, show } = await setup(1);
		await requests[0].answer([photo(10), photo(11)]);
		gallery.reorderSaved([photo(11), photo(10)], 1);
		expect(gallery.photos?.map((p) => p.id)).toEqual([11, 10]);

		await show(2);
		await requests[1].answer([photo(20, 2)]);
		gallery.reorderSaved([photo(11), photo(10)], 1);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);
	});

	it("reloads after a conflict, unless the place changed meanwhile", async () => {
		const { gallery, show } = await setup(1);
		await requests[0].answer([photo(10), photo(11)]);
		gallery.reorderConflict(1);
		await requests[1].answer([photo(11), photo(10)]);
		expect(gallery.photos?.map((p) => p.id)).toEqual([11, 10]);

		gallery.reorderConflict(1);
		await show(2);
		// requests[2] is the conflict reload, requests[3] place 2's own load
		await requests[3].answer([photo(20, 2)]);
		await requests[2].answer([photo(10)]);
		expect(gallery.photos?.map((p) => p.id)).toEqual([20]);

		gallery.reorderConflict(1);
		expect(requests).toHaveLength(4);
	});
});
