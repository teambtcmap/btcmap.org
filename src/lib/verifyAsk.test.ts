import { describe, expect, it } from "vitest";

import { markVerifyAskShown, shouldAskVerify } from "#lib/verifyAsk.js";

const daysAgo = (days: number) =>
	new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

const loaded = { loading: false, failed: false };

describe("shouldAskVerify", () => {
	it("asks on a place verified more than a year ago", () => {
		expect(shouldAskVerify({ verified_at: daysAgo(400) }, loaded)).toBe(true);
	});

	it("asks on a place never verified", () => {
		expect(shouldAskVerify({}, loaded)).toBe(true);
	});

	it("leaves a place verified within the year alone", () => {
		expect(shouldAskVerify({ verified_at: daysAgo(30) }, loaded)).toBe(false);
	});

	it("waits for the details: a bulk-feed row has no verified_at either", () => {
		expect(shouldAskVerify({}, { loading: true, failed: false })).toBe(false);
	});

	// #1722 review: the map drawer keeps the bulk row when the fetch fails
	it("doesn't ask when the details failed to load", () => {
		expect(shouldAskVerify({}, { loading: false, failed: true })).toBe(false);
	});

	it("doesn't ask on a deleted place", () => {
		expect(
			shouldAskVerify(
				{ verified_at: daysAgo(400), deleted_at: "2026-01-01" },
				loaded,
			),
		).toBe(false);
	});
});

describe("markVerifyAskShown", () => {
	// The drawer content remounts on every mobile expand, boost view and
	// area refetch; the place still counts once
	it("counts a place's first showing only", () => {
		expect(markVerifyAskShown(101, "map_drawer")).toBe(true);
		expect(markVerifyAskShown(101, "map_drawer")).toBe(false);
	});

	it("counts each place on its own", () => {
		expect(markVerifyAskShown(201, "map_drawer")).toBe(true);
		expect(markVerifyAskShown(202, "map_drawer")).toBe(true);
		expect(markVerifyAskShown(201, "map_drawer")).toBe(false);
	});

	// The drawer's "See full profile" leads to the page, which asks again:
	// each surface has its own funnel, so the page's showing still counts
	it("counts a place once per surface", () => {
		expect(markVerifyAskShown(301, "map_drawer")).toBe(true);
		expect(markVerifyAskShown(301, "merchant_page")).toBe(true);
		expect(markVerifyAskShown(301, "area_drawer")).toBe(true);
		expect(markVerifyAskShown(301, "merchant_page")).toBe(false);
	});
});
