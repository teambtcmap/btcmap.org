import { describe, expect, it } from "vitest";

import { DETAILS_LOADED, detailsIn } from "#lib/placeDetailsState.js";

describe("detailsIn", () => {
	it("is true once the details are loaded", () => {
		expect(detailsIn(DETAILS_LOADED)).toBe(true);
	});

	it("is false while they load, and after the load failed", () => {
		expect(detailsIn({ loading: true, failed: false })).toBe(false);
		expect(detailsIn({ loading: false, failed: true })).toBe(false);
	});
});
