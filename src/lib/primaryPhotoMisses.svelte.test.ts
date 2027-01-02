import { describe, expect, it, vi } from "vitest";

import {
	confirmPrimaryPhotoMissing,
	primaryPhotoMissing,
} from "./primaryPhotoMisses.svelte";

const URL_901 = "https://api.example/v4/places/901/images/primary";

const answering = (status: number) =>
	vi.fn(() => Promise.resolve(new Response(null, { status })));

describe("confirmPrimaryPhotoMissing", () => {
	it("remembers a place whose primary photo answers 404", async () => {
		const fetchFn = answering(404);
		expect(primaryPhotoMissing(901)).toBe(false);
		await confirmPrimaryPhotoMissing(901, URL_901, fetchFn);
		// GET: api.btcmap.org answers HEAD with 404 on every route
		expect(fetchFn).toHaveBeenCalledWith(URL_901);
		expect(primaryPhotoMissing(901)).toBe(true);
		expect(primaryPhotoMissing(902)).toBe(false);
	});

	it.each([500, 502, 429, 200])(
		"doesn't remember a place when the check answers %i",
		async (status) => {
			await confirmPrimaryPhotoMissing(903, "u", answering(status));
			expect(primaryPhotoMissing(903)).toBe(false);
		},
	);

	it("doesn't remember a place when the check can't reach the API", async () => {
		const fetchFn = vi.fn(() => Promise.reject(new TypeError("offline")));
		await confirmPrimaryPhotoMissing(904, "u", fetchFn);
		expect(primaryPhotoMissing(904)).toBe(false);
	});
});
