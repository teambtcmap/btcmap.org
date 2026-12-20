import { get } from "svelte/store";
import { afterEach, describe, expect, it, vi } from "vitest";

import { trackEvent } from "#lib/analytics.js";
import { updateMerchantHash } from "#lib/merchantDrawerHash.js";
import { ensureBoostData, handleBoost } from "#lib/merchantDrawerLogic.js";
import { boost } from "#lib/store.js";
import type { Place } from "#lib/types.js";

vi.mock("#lib/analytics.js", () => ({ trackEvent: vi.fn() }));
vi.mock("#lib/merchantDrawerHash.js", () => ({ updateMerchantHash: vi.fn() }));

const place = (boostedUntil?: string) =>
	({ id: 42, name: "Cafe", boosted_until: boostedUntil }) as Place;

const inAYear = () => new Date(Date.now() + 365 * 86400000).toISOString();

afterEach(() => {
	boost.set(undefined);
	vi.clearAllMocks();
});

describe("handleBoost", () => {
	it("reports the drawer it was opened from and hands it to the boost flow", async () => {
		await handleBoost(place(), 42, () => {}, "area_drawer");

		expect(trackEvent).toHaveBeenCalledWith("boost_click", {
			source: "area_drawer",
		});
		expect(get(boost)).toEqual({
			id: 42,
			name: "Cafe",
			boost: "",
			source: "area_drawer",
		});
	});

	it("keeps an active boost's end date, so the new one extends it", async () => {
		const until = inAYear();
		await handleBoost(place(until), 42, () => {}, "map_drawer");

		expect(get(boost)).toMatchObject({ boost: until, source: "map_drawer" });
	});

	it("does nothing without a place", async () => {
		await handleBoost(null, null, () => {}, "map_drawer");

		expect(trackEvent).not.toHaveBeenCalled();
		expect(get(boost)).toBeUndefined();
	});
});

describe("ensureBoostData", () => {
	// A drawer opened straight on its boost view (a ?view=boost link, a reload,
	// Back) had no click: the flow still knows its source, but counts no click
	it("fills in the place and source without counting a click", async () => {
		await ensureBoostData(place(), undefined, "map_drawer");

		expect(get(boost)).toMatchObject({ id: 42, source: "map_drawer" });
		expect(trackEvent).not.toHaveBeenCalled();
	});

	it("leaves a boost the drawer's button already started alone", async () => {
		const started = {
			id: 42,
			name: "Cafe",
			boost: "",
			source: "area_drawer",
		} as const;
		boost.set(started);

		await ensureBoostData(place(), started, "map_drawer");

		expect(get(boost)).toBe(started);
	});

	// A deleted place can't be boosted: an old ?view=boost link lands on details
	it("sends a deleted place back to its details instead of the boost flow", async () => {
		const deleted = { ...place(), deleted_at: "2023-04-20T17:31:03Z" };

		await ensureBoostData(deleted, undefined, "map_drawer");

		expect(get(boost)).toBeUndefined();
		expect(updateMerchantHash).toHaveBeenCalledWith(42, "details");
	});
});
