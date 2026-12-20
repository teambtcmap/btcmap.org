import { describe, expect, it } from "vitest";

import {
	compare,
	MARKER,
	median,
	notMeasuredMarkdown,
	summarize,
	toMarkdown,
} from "./compare.mjs";

const sample = (overrides = {}) => ({
	ttfb: 500,
	fcp: 900,
	lcp: 1200,
	lcpElement: { tag: "h1", text: "Kiosk 87" },
	load: 2000,
	ready: 1500,
	requests: 50,
	bytes: {
		html: 20_000,
		js: 300_000,
		css: 30_000,
		img: 0,
		font: 0,
		data: 0,
		other: 0,
	},
	dataRequests: ["api.btcmap.org/v4/places/6556/comments"],
	...overrides,
});

const route = (samples, name = "Place page") => ({
	name,
	path: "/merchant/6556",
	samples,
});

const result = (...routes) => ({ routes });

const base = result(route([sample(), sample(), sample()]));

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
			route([
				sample({ ready: 1000 }),
				sample({ ready: 3000 }),
				{ error: "Timeout" },
			]),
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
		expect(summary.dataRequests).toEqual([
			"api.btcmap.org/v4/places/:id/comments",
		]);
	});

	it("names the LCP element most runs agree on", () => {
		const photo = (requestedAt) => ({
			tag: "img",
			url: "api.btcmap.org/v4/places/1/images/2?h=800",
			requestedAt,
		});
		const summary = summarize(
			route([
				sample({ lcpElement: photo(6000) }),
				sample({ lcpElement: photo(6400) }),
				sample(),
			]),
		);
		expect(summary.lcpElement).toEqual({
			description: "`img` `api.btcmap.org/v4/places/1/images/2?h=800`",
			requestedAt: 6200,
		});
	});
});

describe("compare", () => {
	it("finds nothing in an unchanged route", () => {
		const [row] = compare(base, base);
		expect(row.slower).toEqual([]);
		expect(row.faster).toEqual([]);
	});

	it("finds a slower ready past 10 % and half a second", () => {
		const [row] = compare(base, result(route([sample({ ready: 2100 })])));
		expect(row.slower).toEqual(["ready"]);
	});

	it("ignores a slowdown under half a second", () => {
		const [row] = compare(base, result(route([sample({ ready: 1900 })])));
		expect(row.slower).toEqual([]);
	});

	it("ignores a slowdown under 10 %", () => {
		const slowBase = result(route([sample({ ready: 9000 })]));
		const [row] = compare(slowBase, result(route([sample({ ready: 9800 })])));
		expect(row.slower).toEqual([]);
	});

	it("finds a faster LCP", () => {
		const [row] = compare(base, result(route([sample({ lcp: 500 })])));
		expect(row.faster).toEqual(["lcp"]);
	});

	it("finds more than 20 KB of extra JavaScript", () => {
		const bytes = { ...sample().bytes, js: 300_000 + 21 * 1024 };
		const [row] = compare(base, result(route([sample({ bytes })])));
		expect(row.slower).toEqual(["js"]);
	});

	it("lets 20 KB of extra JavaScript pass", () => {
		const bytes = { ...sample().bytes, js: 300_000 + 20 * 1024 };
		const [row] = compare(base, result(route([sample({ bytes })])));
		expect(row.slower).toEqual([]);
	});

	it("finds an API call the base didn't make", () => {
		const dataRequests = [
			"api.btcmap.org/v4/places/6556/comments",
			"api.btcmap.org/v4/places/6556/photos",
		];
		const [row] = compare(base, result(route([sample({ dataRequests })])));
		expect(row.slower).toEqual(["api"]);
	});

	it("finds a route that stopped showing its content", () => {
		const [row] = compare(
			base,
			result(route([sample(), { error: "Timeout" }])),
		);
		expect(row.status).toBe("stopped");
	});

	it("doesn't blame the PR for a route broken on the base too", () => {
		const broken = result(route([sample(), { error: "Timeout" }]));
		const [row] = compare(broken, broken);
		expect(row.status).toBe("unmeasured");
	});

	it("finds a route that shows its content again", () => {
		const broken = result(route([sample(), { error: "Timeout" }]));
		const [row] = compare(broken, base);
		expect(row.status).toBe("recovered");
	});

	it("doesn't compare a route the base doesn't have", () => {
		const [row] = compare(
			base,
			result(route([sample({ ready: 9000 })], "New page")),
		);
		expect(row.status).toBe("new");
		expect(row.slower).toEqual([]);
	});

	it("takes a missing base as nothing to compare with", () => {
		const [row] = compare(undefined, base);
		expect(row.status).toBe("new");
	});
});

describe("toMarkdown", () => {
	it("says in one line that nothing changed", () => {
		const markdown = toMarkdown(compare(base, base));
		expect(markdown.startsWith(MARKER)).toBe(true);
		expect(markdown).toContain(
			"### Cold start on key routes: no key route changed",
		);
		expect(markdown).not.toContain("within noise");
	});

	it("puts a slower LCP in words, with the element and when it was asked for", () => {
		const photo = {
			tag: "img",
			url: "api.btcmap.org/v4/places/1/images/2?h=800",
			requestedAt: 6300,
		};
		const head = result(
			route([sample({ lcp: 10_300, lcpElement: photo })]),
			route([sample()], "Home"),
		);
		const markdown = toMarkdown(
			compare(result(...base.routes, route([sample()], "Home")), head),
		);
		expect(markdown).toContain("### Cold start on key routes: 1 route slower");
		expect(markdown).toContain(
			"**Place page** `/merchant/6556`: the largest thing on screen appears **9.1 s later** (1.2 s → 10.3 s, +758 %).",
		);
		expect(markdown).toContain(
			'Largest element: `img` `api.btcmap.org/v4/places/1/images/2?h=800`, requested at 6.3 s. Before: `h1` "Kiosk 87".',
		);
		expect(markdown).toContain("The other 1 route is within noise.");
	});

	it("counts slower and faster routes apart", () => {
		const head = result(
			route([sample({ ready: 3000 })]),
			route([sample({ lcp: 300 })], "Home"),
		);
		const markdown = toMarkdown(
			compare(result(...base.routes, route([sample()], "Home")), head),
		);
		expect(markdown).toContain("1 route slower, 1 route faster");
		expect(markdown).toContain("**1.5 s later**");
		expect(markdown).toContain("**0.9 s sooner**");
	});

	it("shows only a changed cell as base → head", () => {
		const markdown = toMarkdown(
			compare(base, result(route([sample({ ready: 3000 })]))),
		);
		expect(markdown).toContain("| Place page | 1.5 s → 3.0 s | 1.2 s |");
	});

	it("counts the runs from the data", () => {
		const markdown = toMarkdown(
			compare(
				base,
				result(route([sample(), sample(), sample(), sample(), sample()])),
			),
		);
		expect(markdown).toContain("median of 5 cold loads");
	});

	it("leaves out the percentage when the base is 0", () => {
		const markdown = toMarkdown(
			compare(
				result(route([sample({ lcp: 0 })])),
				result(route([sample({ lcp: 2000 })])),
			),
		);
		expect(markdown).toContain("appears **2.0 s later** (0.0 s → 2.0 s).");
	});

	it("reports a route that stopped and one broken on both sides apart", () => {
		const broken = (name) => route([sample(), { error: "Timeout" }], name);
		const markdown = toMarkdown(
			compare(
				result(route([sample()]), broken("Home")),
				result(broken("Place page"), broken("Home")),
			),
		);
		expect(markdown).toContain("1 route slower, 1 route not measured");
		expect(markdown).toContain(
			"**Place page** `/merchant/6556`: didn't show its content in 1 of 2 loads.",
		);
		expect(markdown).toContain("on the base too, so it isn't compared.");
	});

	it("shows the PR's numbers alone when the base couldn't be measured", () => {
		const markdown = toMarkdown(compare(undefined, base), { hasBase: false });
		expect(markdown).toContain(
			"### Cold start on key routes: base not measured",
		);
		expect(markdown).toContain("<details open>");
	});

	it("links the run when the PR couldn't be measured", () => {
		const markdown = notMeasuredMarkdown({
			runUrl: "https://example.test/run",
		});
		expect(markdown.startsWith(MARKER)).toBe(true);
		expect(markdown).toContain("not measured");
		expect(markdown).toContain("[Run](https://example.test/run)");
	});
});
