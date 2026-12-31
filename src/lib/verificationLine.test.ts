import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DETAILS_LOADED } from "#lib/placeDetailsState.js";
import { formatVerifiedAge, formatVerifiedHuman } from "#lib/utils.js";
import { verificationLine } from "#lib/verificationLine.js";

const LOADING = { loading: true, failed: false };
const FAILED = { loading: false, failed: true };
const FRESH = "2026-11-17";
const STALE = "2025-02-01";

beforeEach(() => {
	vi.useFakeTimers();
	vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
});
afterEach(() => {
	vi.useRealTimers();
});

describe("verificationLine", () => {
	it("shows a fresh date the same way on both surfaces", () => {
		const date = formatVerifiedHuman(FRESH, "en", { inSentence: true });
		for (const layout of ["page", "drawer"] as const) {
			expect(
				verificationLine({ verified_at: FRESH }, DETAILS_LOADED, layout, "en"),
			).toEqual({
				state: "fresh",
				date,
				staleIcon: undefined,
				offerVerify: true,
				ask: false,
			});
		}
	});

	it("reads a stale date as a date on the page, with a clock", () => {
		expect(
			verificationLine({ verified_at: STALE }, DETAILS_LOADED, "page", "en"),
		).toMatchObject({
			state: "stale",
			date: formatVerifiedHuman(STALE, "en", { inSentence: true }),
			staleIcon: "schedule",
			ask: true,
			// The page asks under the comment box, so its link stays
			offerVerify: true,
		});
	});

	it("reads a stale date as its age in the drawer", () => {
		expect(
			verificationLine({ verified_at: STALE }, DETAILS_LOADED, "drawer", "en"),
		).toMatchObject({
			state: "stale",
			date: formatVerifiedAge(STALE, "en"),
			staleIcon: "error_outline",
			ask: true,
			// The ask under the line takes the link's place
			offerVerify: false,
		});
	});

	it("names a never-verified place, and asks about it", () => {
		expect(verificationLine({}, DETAILS_LOADED, "page", "en")).toEqual({
			state: "never",
			date: undefined,
			staleIcon: undefined,
			offerVerify: true,
			ask: true,
		});
		expect(verificationLine({}, DETAILS_LOADED, "drawer", "en")).toMatchObject({
			state: "never",
			offerVerify: false,
			ask: true,
		});
	});

	it("waits in the drawer while the details load: the bulk row has no date", () => {
		expect(verificationLine({}, LOADING, "drawer", "en")).toEqual({
			state: "loading",
			date: undefined,
			staleIcon: undefined,
			offerVerify: false,
			ask: false,
		});
	});

	it("shows a date the bulk row already has while the details load", () => {
		expect(
			verificationLine({ verified_at: FRESH }, LOADING, "drawer", "en"),
		).toMatchObject({ state: "fresh", offerVerify: false, ask: false });
	});

	it("offers the link but doesn't ask when the drawer's details failed", () => {
		expect(verificationLine({}, FAILED, "drawer", "en")).toMatchObject({
			state: "never",
			offerVerify: true,
			ask: false,
		});
	});

	it("keeps only the date on a deleted place", () => {
		for (const layout of ["page", "drawer"] as const) {
			expect(
				verificationLine(
					{ verified_at: STALE, deleted_at: "2026-12-01" },
					DETAILS_LOADED,
					layout,
					"en",
				),
			).toMatchObject({ state: "stale", offerVerify: false, ask: false });
		}
	});
});
