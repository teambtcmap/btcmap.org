// Compares two measure.mjs results, base and head, route by route, and prints
// the PR comment: what got slower or faster in words, all numbers collapsed
// underneath. It reports and never fails; reviewers decide. See
// docs/key-routes.md.
//
//   node scripts/cold-start/compare.mjs base.json head.json [--docs-url URL] [--run-url URL]
//
// A missing base file means the base couldn't be measured; the comment then
// shows the PR's numbers alone. A missing head file gets a comment that says
// so and links the run.
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

// Marks the comment so the workflow edits it instead of adding another
export const MARKER = "<!-- cold-start-report -->";

// A timing change worth a line: both more than 10 % and more than half a
// second. Timings come from emulated throttling but still wobble a few
// hundred ms on shared CI machines; bytes don't wobble.
const TIMING_THRESHOLD = { ratio: 0.1, ms: 500 };
// Transferred bytes, gzip-compressed as vite preview and Netlify send them
const JS_THRESHOLD_BYTES = 20 * 1024;

export const median = (numbers) => {
	if (!numbers.length) return undefined;
	const sorted = [...numbers].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? sorted[middle]
		: (sorted[middle - 1] + sorted[middle]) / 2;
};

// /v4/places/6556/comments and /v4/places/11274/comments are the same call
const normalizeRequest = (request) => request.replace(/\/\d+(?=\/|$)/g, "/:id");

const describeElement = (element) => {
	if (element?.url) return `\`${element.tag ?? "img"}\` \`${element.url}\``;
	if (!element?.tag) return undefined;
	return `\`${element.tag}\`${element.text ? ` "${element.text}"` : ""}`;
};

// The element most runs agree is the LCP, with its median request time
const commonLcpElement = (samples) => {
	const groups = new Map();
	for (const { lcpElement } of samples) {
		const key = describeElement(lcpElement);
		if (!key) continue;
		groups.set(key, [...(groups.get(key) ?? []), lcpElement]);
	}
	const [description, elements] =
		[...groups].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
	if (!description) return undefined;
	const requestedAt = median(
		elements
			.map((element) => element.requestedAt)
			.filter((time) => time !== undefined),
	);
	return { description, requestedAt };
};

export const summarize = (route) => {
	const ok = route.samples.filter((sample) => !sample.error);
	const pick = (read) => median(ok.map(read));
	const total = (sample) =>
		Object.values(sample.bytes).reduce((sum, bytes) => sum + bytes, 0);
	return {
		name: route.name,
		path: route.path,
		runs: route.samples.length,
		failedRuns: route.samples.length - ok.length,
		ready: pick((sample) => sample.ready),
		lcp: pick((sample) => sample.lcp),
		lcpElement: commonLcpElement(ok),
		ttfb: pick((sample) => sample.ttfb),
		jsBytes: pick((sample) => sample.bytes.js),
		totalBytes: pick(total),
		requests: pick((sample) => sample.requests),
		dataRequests: [
			...new Set(
				ok.flatMap((sample) => sample.dataRequests.map(normalizeRequest)),
			),
		].sort(),
	};
};

const seconds = (value) =>
	value === undefined ? "–" : `${(value / 1000).toFixed(1)} s`;
const kb = (value) =>
	value === undefined ? "–" : `${Math.round(value / 1024)} KB`;
const count = (value) =>
	value === undefined ? "–" : String(Math.round(value));

const timingChange = (before, after) => {
	const delta = after - before;
	if (
		Math.abs(delta) <= TIMING_THRESHOLD.ms ||
		Math.abs(delta) <= before * TIMING_THRESHOLD.ratio
	) {
		return 0;
	}
	return Math.sign(delta);
};

const timingSentence = (what, field, before, after) => {
	const delta = Math.abs(after[field] - before[field]);
	const direction = after[field] > before[field] ? "later" : "sooner";
	const change = before[field]
		? `, ${after[field] > before[field] ? "+" : "−"}${Math.abs(Math.round(((after[field] - before[field]) / before[field]) * 100))} %`
		: "";
	return `${what} **${seconds(delta)} ${direction}** (${seconds(before[field])} → ${seconds(after[field])}${change}).`;
};

const lcpCause = (before, after) => {
	const element = after.lcpElement;
	if (!element) return undefined;
	const requested =
		element.requestedAt === undefined
			? ""
			: `, requested at ${seconds(element.requestedAt)}`;
	const previous =
		before.lcpElement && before.lcpElement.description !== element.description
			? ` Before: ${before.lcpElement.description}.`
			: "";
	return `Largest element: ${element.description}${requested}.${previous}`;
};

const addedRequests = (before, after) =>
	after.dataRequests.filter(
		(request) => !before.dataRequests.includes(request),
	);

// Each metric says whether it moved (1 slower, −1 faster, 0 within noise)
// and how to put that in words
const METRICS = {
	ready: {
		change: (before, after) => timingChange(before.ready, after.ready),
		lines: (before, after) => [
			timingSentence("shows what the visitor came for", "ready", before, after),
		],
	},
	lcp: {
		change: (before, after) => timingChange(before.lcp, after.lcp),
		lines: (before, after) => {
			const sentence = timingSentence(
				"the largest thing on screen appears",
				"lcp",
				before,
				after,
			);
			const cause = after.lcp > before.lcp && lcpCause(before, after);
			return cause ? [sentence, cause] : [sentence];
		},
	},
	js: {
		change: (before, after) => {
			const delta = after.jsBytes - before.jsBytes;
			return Math.abs(delta) > JS_THRESHOLD_BYTES ? Math.sign(delta) : 0;
		},
		lines: (before, after) => {
			const delta = after.jsBytes - before.jsBytes;
			return [
				`loads **${kb(Math.abs(delta))} ${delta > 0 ? "more" : "less"} JavaScript** while loading (${kb(before.jsBytes)} → ${kb(after.jsBytes)}, gzip).`,
			];
		},
	},
	api: {
		change: (before, after) => (addedRequests(before, after).length ? 1 : 0),
		lines: (before, after) => [
			`makes **new API calls** while loading: ${addedRequests(before, after)
				.map((request) => `\`${request}\``)
				.join(", ")}.`,
		],
	},
};

// A route's verdict:
//   slower / faster: metrics that moved past the thresholds
//   stopped: shows its content on the base but not with this PR
//   recovered: shows its content again; it didn't on the base
//   unmeasured: didn't show its content on either side
//   new: no base to compare with
export const compare = (base, head) => {
	const baseRoutes = new Map(
		(base?.routes ?? []).map((route) => [route.name, summarize(route)]),
	);
	return head.routes.map((route) => {
		const after = summarize(route);
		const before = baseRoutes.get(route.name);
		const row = { before, after, slower: [], faster: [], status: "compared" };
		const headBroken = after.failedRuns > 0;
		const baseBroken = before ? before.failedRuns > 0 : false;
		if (!before) row.status = "new";
		else if (headBroken && baseBroken) row.status = "unmeasured";
		else if (headBroken) row.status = "stopped";
		else if (baseBroken) row.status = "recovered";
		if (row.status !== "compared") return row;
		for (const [metric, { change }] of Object.entries(METRICS)) {
			const moved = change(before, after);
			if (moved > 0) row.slower.push(metric);
			if (moved < 0) row.faster.push(metric);
		}
		return row;
	});
};

const isSlower = (row) => row.slower.length > 0 || row.status === "stopped";
const isFaster = (row) =>
	!isSlower(row) && (row.faster.length > 0 || row.status === "recovered");

const routeLines = (row) => {
	const { before, after, status } = row;
	const title = `**${after.name}** \`${after.path}\``;
	const loads = (summary) => `${summary.failedRuns} of ${summary.runs} loads`;
	if (status === "stopped") {
		return [`${title}: didn't show its content in ${loads(after)}.`];
	}
	if (status === "recovered") {
		return [
			`${title}: shows its content again; on the base it didn't in ${loads(before)}.`,
		];
	}
	if (status === "unmeasured") {
		return [
			`${title}: didn't show its content in ${loads(after)}, on the base too, so it isn't compared.`,
		];
	}
	return [...row.slower, ...row.faster].flatMap((metric) => {
		const [first, ...rest] = METRICS[metric].lines(before, after);
		return [`${title}: ${first}`, ...rest];
	});
};

const headline = (rows, hasBase) => {
	if (!hasBase) return "base not measured";
	const routes = (n) => `${n} route${n === 1 ? "" : "s"}`;
	const slower = rows.filter(isSlower).length;
	const faster = rows.filter(isFaster).length;
	const unmeasured = rows.filter((row) => row.status === "unmeasured").length;
	const parts = [
		slower && `${routes(slower)} slower`,
		faster && `${routes(faster)} faster`,
		unmeasured && `${routes(unmeasured)} not measured`,
	].filter(Boolean);
	return parts.length ? parts.join(", ") : "no key route changed";
};

const cell = (format, before, after) => {
	if (before === undefined || format(before) === format(after)) {
		return format(after);
	}
	return `${format(before)} → ${format(after)}`;
};

const footer = ({ docsUrl, runUrl }) =>
	[
		`[What these numbers mean](${docsUrl ?? "docs/key-routes.md"})`,
		runUrl && `[Run](${runUrl})`,
	]
		.filter(Boolean)
		.join(" · ");

export const toMarkdown = (rows, { hasBase = true, ...links } = {}) => {
	const changed = rows.filter((row) => routeLines(row).length);
	const quiet = rows.length - changed.length;
	const runs = Math.max(...rows.map((row) => row.after.runs));
	const lines = [
		MARKER,
		`### Cold start on key routes: ${headline(rows, hasBase)}`,
		"",
	];
	if (!hasBase) {
		lines.push(
			"The base branch couldn't be built or measured, so there is nothing to compare with. These are this PR's numbers.",
			"",
		);
	}
	for (const row of hasBase ? changed : []) {
		lines.push(...routeLines(row), "");
	}
	if (hasBase && changed.length && quiet) {
		lines.push(
			`The other ${quiet} route${quiet === 1 ? " is" : "s are"} within noise.`,
			"",
		);
	}
	lines.push(
		`<details${hasBase ? "" : " open"}><summary>All routes (median of ${runs} cold loads, phone on slow 4G)</summary>`,
		"",
		"| Route | Ready | LCP | Server | JS (gzip) | All bytes | Requests |",
		"| --- | --- | --- | --- | --- | --- | --- |",
	);
	for (const { before, after } of rows) {
		lines.push(
			`| ${after.name} | ${cell(seconds, before?.ready, after.ready)} | ${cell(seconds, before?.lcp, after.lcp)} | ${cell(seconds, before?.ttfb, after.ttfb)} | ${cell(kb, before?.jsBytes, after.jsBytes)} | ${cell(kb, before?.totalBytes, after.totalBytes)} | ${cell(count, before?.requests, after.requests)} |`,
		);
	}
	lines.push("", "</details>", "", `Base → this PR. ${footer(links)}`);
	return lines.join("\n");
};

export const notMeasuredMarkdown = (links = {}) =>
	[
		MARKER,
		"### Cold start on key routes: not measured",
		"",
		"This PR couldn't be built or measured, so there is no report. The run has the error.",
		"",
		footer(links),
	].join("\n");

const readResult = async (path) => {
	try {
		return JSON.parse(await readFile(path, "utf8"));
	} catch {
		return undefined;
	}
};

const main = async () => {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			"docs-url": { type: "string" },
			"run-url": { type: "string" },
		},
	});
	const links = { docsUrl: values["docs-url"], runUrl: values["run-url"] };
	const [base, head] = await Promise.all(positionals.map(readResult));
	const report = head
		? toMarkdown(compare(base, head), { hasBase: Boolean(base), ...links })
		: notMeasuredMarkdown(links);
	process.stdout.write(`${report}\n`);
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	await main();
}
