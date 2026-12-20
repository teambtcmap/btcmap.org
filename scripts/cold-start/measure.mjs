// Loads each key route cold, as a first-time visitor on a mid-range phone
// would, and writes what it cost to a JSON file. Compare two such files with
// compare.mjs. See docs/key-routes.md.
//
//   node scripts/cold-start/measure.mjs --base-url http://127.0.0.1:4173 --out head.json
import { writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";

import { KEY_ROUTES } from "./key-routes.mjs";

// Close to Lighthouse's mobile preset: a slow 4G link and a CPU four times
// slower than the machine running the test, applied by the browser rather
// than simulated. `ttfb` is the browser's responseStart: the throttled
// round trip plus the time SSR and its API calls take, which run unthrottled.
const NETWORK = {
	offline: false,
	latency: 150,
	downloadThroughput: (1.6 * 1024 * 1024) / 8,
	uploadThroughput: (750 * 1024) / 8,
};
const CPU_SLOWDOWN = 4;
// A mid-range phone; the warm-up load uses it too, so it fetches the same
// image sizes the measured loads do
const DEVICE = {
	viewport: { width: 390, height: 844 },
	deviceScaleFactor: 1,
	isMobile: true,
	hasTouch: true,
	locale: "en-US",
};
const READY_TIMEOUT_MS = 120_000;
const SETTLE_TIMEOUT_MS = 15_000;

const { values } = parseArgs({
	options: {
		"base-url": { type: "string", default: "http://127.0.0.1:4173" },
		out: { type: "string", default: "cold-start.json" },
		runs: { type: "string", default: "3" },
		only: { type: "string" },
	},
});
const runs = Number(values.runs);
const routes = values.only
	? KEY_ROUTES.filter((route) => route.name === values.only)
	: KEY_ROUTES;

const routeUrl = (route) => new URL(route.path, values["base-url"]).href;

const kindOf = (url, type) => {
	const { pathname } = new URL(url);
	if (type === "Document") return "html";
	if (type === "Script" || pathname.endsWith(".js")) return "js";
	if (type === "Stylesheet" || pathname.endsWith(".css")) return "css";
	if (type === "Image") return "img";
	if (type === "Font") return "font";
	if (type === "Fetch" || type === "XHR") return "data";
	return "other";
};

const measureIn = async (context, route) => {
	const page = await context.newPage();
	await page.addInitScript(() => {
		window.__lcp = { time: 0 };
		new PerformanceObserver((list) => {
			for (const entry of list.getEntries()) {
				window.__lcp = {
					time: entry.startTime,
					url: entry.url || undefined,
					tag: entry.element?.tagName.toLowerCase(),
					text: entry.url
						? undefined
						: entry.element?.textContent?.trim().slice(0, 40),
				};
			}
		}).observe({ type: "largest-contentful-paint", buffered: true });
	});

	const cdp = await context.newCDPSession(page);
	await cdp.send("Network.enable");
	await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
	await cdp.send("Network.emulateNetworkConditions", NETWORK);
	await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });

	// Bytes on the wire per request, timed from the document request on
	let navigationStart;
	const requests = new Map();
	cdp.on(
		"Network.requestWillBeSent",
		({ requestId, request, type, timestamp }) => {
			if (!request.url.startsWith("http")) return;
			if (type === "Document" && navigationStart === undefined) {
				navigationStart = timestamp;
			}
			requests.set(requestId, {
				url: request.url,
				kind: kindOf(request.url, type),
				start: timestamp,
				bytes: 0,
			});
		},
	);
	cdp.on("Network.dataReceived", ({ requestId, encodedDataLength }) => {
		const entry = requests.get(requestId);
		if (entry) entry.bytes += encodedDataLength;
	});
	cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
		const entry = requests.get(requestId);
		if (entry) entry.bytes = encodedDataLength;
	});

	await page.goto(routeUrl(route), { waitUntil: "commit" });
	const readyHandle = await page.waitForFunction(
		({ selector, text, loaded }) => {
			for (const element of document.querySelectorAll(selector)) {
				const box = element.getBoundingClientRect();
				if (box.width === 0 || box.height === 0) continue;
				if (text && !element.textContent?.includes(text)) continue;
				if (loaded) {
					// A gallery lays out its other photos beside the one on screen:
					// only an image the visitor can see counts
					const onScreen =
						box.bottom > 0 &&
						box.right > 0 &&
						box.top < window.innerHeight &&
						box.left < window.innerWidth;
					if (!onScreen) continue;
					// An image counts once it has arrived, not when its box is laid out
					if (!(element.complete && element.naturalWidth > 0)) continue;
				}
				return performance.now();
			}
			return false;
		},
		route.ready,
		{ polling: "raf", timeout: READY_TIMEOUT_MS },
	);
	const found = await readyHandle.jsonValue();
	// The content is on screen, so the run counts from here on: a load event
	// held up by a slow third party only leaves `load` at 0
	await page
		.waitForLoadState("load", { timeout: SETTLE_TIMEOUT_MS })
		.catch(() => {});
	// Let requests already under way finish, so their bytes are complete; a
	// long download (the places sync) counts with what arrived by then
	await page
		.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT_MS })
		.catch(() => {});
	// LCP isn't final until the images on screen have painted
	await page
		.waitForFunction(
			() =>
				[...document.images].every((image) => {
					const box = image.getBoundingClientRect();
					const onScreen = box.bottom > 0 && box.top < window.innerHeight;
					return !onScreen || image.complete;
				}),
			undefined,
			{ timeout: SETTLE_TIMEOUT_MS },
		)
		.catch(() => {});
	await page.evaluate(
		() =>
			new Promise((resolve) =>
				requestAnimationFrame(() => setTimeout(resolve)),
			),
	);
	const paint = await page.evaluate(() => {
		const navigation = performance.getEntriesByType("navigation")[0];
		const fcp = performance.getEntriesByName("first-contentful-paint")[0];
		return {
			ttfb: navigation?.responseStart ?? 0,
			fcp: fcp?.startTime ?? 0,
			lcp: window.__lcp.time,
			lcpElement: window.__lcp,
			load: navigation?.loadEventEnd ?? 0,
		};
	});
	// Nothing is on screen before the first paint, even when it is laid out
	const ready = Math.max(found, paint.fcp);

	// The cold-start payload: everything asked for until the page has both
	// loaded and shown its content
	const cutoff = Math.max(ready, paint.load);
	const cold = [...requests.values()].filter(
		(request) => (request.start - navigationStart) * 1000 <= cutoff,
	);
	const bytes = { html: 0, js: 0, css: 0, img: 0, font: 0, data: 0, other: 0 };
	for (const request of cold) bytes[request.kind] += request.bytes;
	// BTC Map's own API calls; map tiles and glyphs vary with the viewport
	const dataRequests = cold
		.filter((request) => request.kind === "data")
		.map(({ url }) => new URL(url))
		.filter(({ host }) => host.endsWith("btcmap.org"))
		.map(({ host, pathname }) => `${host}${pathname}`)
		.sort();

	// What the LCP is, and when the page asked for it if it is an image: a late
	// request is the usual reason a photo paints late
	const { lcpElement, ...timings } = paint;
	const lcpRequest = lcpElement.url
		? [...requests.values()].find((request) => request.url === lcpElement.url)
		: undefined;
	const lcpUrl = lcpElement.url ? new URL(lcpElement.url) : undefined;

	return {
		...timings,
		lcpElement: {
			tag: lcpElement.tag,
			text: lcpElement.text,
			url: lcpUrl
				? `${lcpUrl.host}${lcpUrl.pathname}${lcpUrl.search}`
				: undefined,
			requestedAt: lcpRequest
				? (lcpRequest.start - navigationStart) * 1000
				: undefined,
		},
		ready,
		requests: cold.length,
		bytes,
		dataRequests,
	};
};

// A fresh context per run, closed however the run ends: a failed run would
// otherwise leave its page loading and throttled beside the next one
const measureOnce = async (browser, route) => {
	const context = await browser.newContext({
		...DEVICE,
		// A service worker would serve the second run from its cache
		serviceWorkers: "block",
	});
	try {
		return await measureIn(context, route);
	} finally {
		await context.close();
	}
};

// CHROMIUM_PATH: a Chromium other than the one `playwright install` fetched
const browser = await chromium.launch({
	executablePath: process.env.CHROMIUM_PATH || undefined,
});

// One unmeasured load first: the API resizes a photo on its first request and
// caches it, and whichever side ran first would otherwise pay for that
const warmUp = async (route) => {
	const context = await browser.newContext({
		...DEVICE,
		serviceWorkers: "block",
	});
	try {
		const page = await context.newPage();
		await page
			.goto(routeUrl(route), { waitUntil: "load" })
			.then(() =>
				page.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT_MS }),
			)
			.catch(() => {});
	} finally {
		await context.close();
	}
};

const results = [];
for (const route of routes) {
	await warmUp(route);
	const samples = [];
	for (let run = 0; run < runs; run++) {
		try {
			samples.push(await measureOnce(browser, route));
		} catch (error) {
			console.error(`${route.name} run ${run + 1}: ${error.message}`);
			samples.push({ error: error.message.split("\n")[0] });
		}
	}
	const ok = samples.filter((sample) => !sample.error);
	console.error(
		`${route.name}: ${ok.length}/${runs} runs, ready ${ok.map((sample) => Math.round(sample.ready)).join(", ")} ms`,
	);
	results.push({ name: route.name, path: route.path, samples });
}
await browser.close();

await writeFile(
	values.out,
	`${JSON.stringify({ network: NETWORK, cpuSlowdown: CPU_SLOWDOWN, routes: results }, null, "\t")}\n`,
);
