import { get } from "svelte/store";
import { afterEach, describe, expect, it, vi } from "vitest";

import { trackEvent, trackFailure } from "#lib/analytics.js";
import { boostFunnel, openBoostFlow, startBoost } from "#lib/boost.js";
import { boost } from "#lib/store.js";
import type { Place } from "#lib/types.js";

vi.mock("#lib/analytics.js", () => ({
	trackEvent: vi.fn(),
	trackFailure: vi.fn(),
}));

const place = (fields: Partial<Place> = {}) =>
	({ id: 42, name: "Cafe", ...fields }) as Place;

const inAYear = () => new Date(Date.now() + 365 * 86400000).toISOString();
const aYearAgo = () => new Date(Date.now() - 365 * 86400000).toISOString();

afterEach(() => {
	boost.set(undefined);
	vi.clearAllMocks();
});

describe("startBoost", () => {
	it("counts the press and opens the flow for the place, with its source", () => {
		startBoost(place(), "area_card");

		expect(trackEvent).toHaveBeenCalledWith("boost_click", {
			source: "area_card",
		});
		expect(get(boost)).toEqual({
			id: 42,
			name: "Cafe",
			boost: "",
			source: "area_card",
		});
	});

	it("carries an active boost's end, so the new one extends it", () => {
		const until = inAYear();
		startBoost(place({ boosted_until: until }), "map_drawer");

		expect(get(boost)).toMatchObject({ boost: until });
	});

	it("drops a boost that has already ended", () => {
		startBoost(place({ boosted_until: aYearAgo() }), "map_drawer");

		expect(get(boost)).toMatchObject({ boost: "" });
	});

	// The area drawer's Boost button stays clickable beside the open modal
	it("counts one press per opening of the flow for a place", () => {
		startBoost(place(), "area_drawer");
		startBoost(place(), "area_drawer");

		expect(trackEvent).toHaveBeenCalledTimes(1);
	});

	it("counts a press for another place while the flow is open", () => {
		startBoost(place(), "area_drawer");
		startBoost(place({ id: 7, name: "Bar" }), "area_drawer");

		expect(trackEvent).toHaveBeenCalledTimes(2);
		expect(get(boost)).toMatchObject({ id: 7, name: "Bar" });
	});
});

describe("openBoostFlow", () => {
	it("opens the flow without counting a press", () => {
		openBoostFlow(place(), "map_drawer");

		expect(get(boost)).toMatchObject({ id: 42, source: "map_drawer" });
		expect(trackEvent).not.toHaveBeenCalled();
	});
});

describe("boostFunnel", () => {
	const request = { source: "merchant_page", months: 3 } as const;

	it("counts the invoice request", () => {
		boostFunnel().invoiceRequested(request);

		expect(trackEvent).toHaveBeenCalledWith("boost_invoice_click", request);
	});

	it("reports a failed request with what was asked for", () => {
		const funnel = boostFunnel();
		const error = new Error("down");
		funnel.invoiceRequested(request);
		funnel.invoiceFailed(error);

		expect(trackFailure).toHaveBeenCalledWith(
			"boost_invoice_failure",
			request,
			error,
		);
	});

	// The payment poller calls back on every paid answer until the flow
	// finishes, and again after a failed finish
	it("reports one success per invoice, however often it is paid", () => {
		const funnel = boostFunnel();
		funnel.invoiceRequested(request);
		funnel.paid();
		funnel.paid();

		const successes = vi
			.mocked(trackEvent)
			.mock.calls.filter(([name]) => name === "boost_success");
		expect(successes).toEqual([["boost_success", request]]);
	});

	it("reports the invoice asked for last, after a failed one", () => {
		const funnel = boostFunnel();
		funnel.invoiceRequested({ source: "merchant_page", months: 1 });
		funnel.invoiceFailed(new Error("down"));
		funnel.invoiceRequested(request);
		funnel.paid();

		expect(trackEvent).toHaveBeenLastCalledWith("boost_success", request);
	});

	it("reports nothing paid before an invoice was asked for", () => {
		const funnel = boostFunnel();
		funnel.paid();
		funnel.invoiceFailed(new Error("down"));

		expect(trackEvent).not.toHaveBeenCalled();
		expect(trackFailure).not.toHaveBeenCalled();
	});
});
