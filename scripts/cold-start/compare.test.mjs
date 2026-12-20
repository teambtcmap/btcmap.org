import { describe, expect, it } from "vitest";

import { compare, median, summarize, toMarkdown } from "./compare.mjs";

const sample = (overrides = {}) => ({
	ttfb: 500,
	fcp: 900,
	lcp: 1200,
	load: 2000,
	ready: 1500,
	requests: 50,
	bytes: { html: 20_000, js: 300_000, css: 30_000, img: 0, font: 0, data: 0, other: 0 },
	dataRequests: ["api.btcmap.org/v4/places/6556/comments"],
	...overrides,
});

const route = (samples, name = "Place page") => ({
	name,
	path: "/merchant/6556",
	samples,
});

const result = (...routes) => ({ routes });

describe("median", () => {
	it("takes the middle value of an odd count", () => {
		expect(median([3, 1, 2])).toBe(2);
	});

	it("averages the two middle values of an even count", () => {
		expect(median([4, 1, 3, 2])).toBe(2.5);
	});

	it("is undefined without values", () => {
		expect(median([])).toBeUndefined();
	});
});

describe("summarize", () => {
	it("leaves failed runs out of the medians and counts them", () => {
		const summary = summarize(
			route([sample({ ready: 1000 }), sample({ ready: 3000 }), { error: "Timeout" }]),
		);
		expect(summary.ready).toBe(2000);
		expect(summary.failedRuns).toBe(1);
	});

	it("treats the same call for another id as one request", () => {
		const summary = summarize(
			route([
				sample({ dataRequests: ["api.btcmap.org/v4/places/6556/comments"] }),
				sample({ dataRequests: ["api.btcmap.org/v4/places/11274/comments"] }),
			]),
		);
		expect(summary.dataRequests).toEqual(["api.btcmap.org/v4/places/:id/comments"]);
	});
});

describe("compare", () => {
	const base = result(route([sample(), sample(), sample()]));

	it("passes an unchanged route", () => {
		const [row] = compare(base, base);
		expect(row.problems).toEqual([]);
		expect(row.warnings).toEqual([]);
	});

	it("fails when ready is a quarter and a second slower", () => {
		const [row] = compare(base, result(route([sample({ ready: 2600 })])));
		expect(row.problems).toEqual(["ready got slower"]);
	});

	it("only warns about a small slowdown", () => {
		const [row] = compare(base, result(route([sample({ ready: 1900 })])));
		expect(row.problems).toEqual([]);
		expect(row.warnings).toEqual(["ready got slower"]);
	});

	it("does not fail a large ratio under the time floor", () => {
		const [row] = compare(base, result(route([sample({ ready: 2400 })])));
		expect(row.problems).toEqual([]);
	});

	it("fails when LCP is a quarter and a second slower", () => {
		const [row] = compare(base, result(route([sample({ lcp: 2300 })])));
		expect(row.problems).toEqual(["LCP got slower"]);
	});

	it("fails on more than 20 KB of extra JavaScript", () => {
		const bytes = { ...sample().bytes, js: 300_000 + 21 * 1024 };
		const [row] = compare(base, result(route([sample({ bytes })])));
		expect(row.problems).toEqual(["more JavaScript before ready"]);
	});

	it("lets 20 KB of extra JavaScript pass", () => {
		const bytes = { ...sample().bytes, js: 300_000 + 20 * 1024 };
		const [row] = compare(base, result(route([sample({ bytes })])));
		expect(row.problems).toEqual([]);
	});

	it("warns about an API call the base didn't make", () => {
		const dataRequests = [
			"api.btcmap.org/v4/places/6556/comments",
			"api.btcmap.org/v4/places/6556/photos",
		];
		const [row] = compare(base, result(route([sample({ dataRequests })])));
		expect(row.warnings).toEqual(["new API calls: api.btcmap.org/v4/places/:id/photos"]);
	});

	it("fails a route that never got ready", () => {
		const [row] = compare(base, result(route([sample(), { error: "Timeout" }])));
		expect(row.problems).toEqual(["1 of 2 runs never got ready"]);
	});

	it("reports a route the base doesn't have without comparing it", () => {
		const [row] = compare(base, result(route([sample({ ready: 9000 })], "New page")));
		expect(row.before).toBeUndefined();
		expect(row.problems).toEqual([]);
	});
});

describe("toMarkdown", () => {
	it("shows base, head and the change, and lists the problems", () => {
		const head = result(route([sample({ ready: 2600 })]));
		const markdown = toMarkdown(compare(result(route([sample()])), head));
		expect(markdown).toContain("1.50 s → 2.60 s (+1.10 s)");
		expect(markdown).toContain("- ❌ **Place page**: ready got slower");
	});
});
