import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MerchantShareSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { shareMerchant } from "#lib/utils.js";

import { createShareConfirm } from "./shareConfirm.svelte";

vi.mock("#lib/analytics.js", () => ({ trackEvent: vi.fn() }));
vi.mock("#lib/utils.js", () => ({ shareMerchant: vi.fn() }));

// Effects run once the microtasks are done (the server build of "svelte",
// as in countryNames.svelte.test.ts), so before the clock is faked
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

// The helper as a Share button sets it up, then the clock is faked
const setup = async (source: MerchantShareSource = "header") => {
	let link: ReturnType<typeof createShareConfirm> | undefined;
	const destroy = $effect.root(() => {
		link = createShareConfirm(() => source);
	});
	await flush();
	vi.useFakeTimers();
	if (!link) throw new Error("the helper was not set up");
	return { link, destroy };
};

beforeEach(() => {
	vi.mocked(trackEvent).mockClear();
	vi.mocked(shareMerchant).mockClear();
});

afterEach(() => {
	vi.useRealTimers();
});

describe("createShareConfirm", () => {
	it("copies the link, reports the source and confirms for two seconds", async () => {
		const { link, destroy } = await setup("actions");
		expect(link.confirmed).toBe(false);

		link.share(42);
		expect(shareMerchant).toHaveBeenCalledWith(42);
		expect(trackEvent).toHaveBeenCalledWith("merchant_share_click", {
			source: "actions",
		});
		expect(link.confirmed).toBe(true);

		vi.advanceTimersByTime(1999);
		expect(link.confirmed).toBe(true);
		vi.advanceTimersByTime(1);
		expect(link.confirmed).toBe(false);
		destroy();
	});

	it("a second press starts the two seconds again", async () => {
		const { link, destroy } = await setup();
		link.share(1);
		vi.advanceTimersByTime(1500);
		link.share(1);
		vi.advanceTimersByTime(1500);
		expect(link.confirmed).toBe(true);
		vi.advanceTimersByTime(500);
		expect(link.confirmed).toBe(false);
		destroy();
	});

	it("drops the pending reset when its component goes", async () => {
		const { link, destroy } = await setup();
		link.share(1);
		destroy();
		expect(vi.getTimerCount()).toBe(0);
		expect(link.confirmed).toBe(true);
	});
});
