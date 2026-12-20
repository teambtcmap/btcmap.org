// Compares two measure.mjs results, base and head, route by route, and prints
// the PR comment: what got slower or faster in words, all numbers collapsed
// underneath. It reports and never fails; reviewers decide. See
// docs/key-routes.md.
//
//   node scripts/cold-start/compare.mjs base.json head.json [docs-url]
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// Marks the comment so the workflow edits it instead of adding another
export const MARKER = "<!-- cold-start-report -->";

// A change worth a line in the comment. Timings come from emulated throttling
// but still wobble a few hundred ms on shared CI machines; bytes don't wobble.
// Bytes are uncompressed (vite preview doesn't compress), about three times
// what Netlify sends.
export const THRESHOLDS = {
	timing: { ratio: 0.1, ms: 500 },
	jsBytes: 20 * 1024,
};

export const median = (numbers) => {
	if (!numbers.length) return undefined;
	const sorted = [...numbers].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2
		? sorted[middle]
		: (sorted[middle - 1] + sorted[middle]) / 2;
};

// /v4/places/6556/comments and /v4/places/11274/comments are the same call
const normalizeRequest = (request) =>
	request.replace(/\/\d+(?=\/|$)/g, "/:id");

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

const timingChange = (base, head) => {
	const delta = head - base;
	const { ratio, ms } = THRESHOLDS.timing;
	if (Math.abs(delta) <= ms || Math.abs(delta) <= base * ratio) return 0;
	return Math.sign(delta);
};

// Each row's findings: `slower` and `faster` list what changed past the
// thresholds, `broken` is a route that didn't show its content in every load
export const compare = (base, head) => {
	const baseRoutes = new Map(
		base.routes.map((route) => [route.name, summarize(route)]),
	);
	return head.routes.map((route) => {
		const after = summarize(route);
		const before = baseRoutes.get(route.name);
		const slower = [];
		const faster = [];
		const broken = after.failedRuns > 0;
		if (before && !before.failedRuns && !broken) {
			for (const metric of ["ready", "lcp"]) {
				const change = timingChange(before[metric], after[metric]);
				if (change > 0) slower.push(metric);
				if (change < 0) faster.push(metric);
			}
			const jsDelta = after.jsBytes - before.jsBytes;
			if (jsDelta > THRESHOLDS.jsBytes) slower.push("js");
			if (jsDelta < -THRESHOLDS.jsBytes) faster.push("js");
			const newRequests = after.dataRequests.filter(
				(request) => !before.dataRequests.includes(request),
			);
			if (newRequests.length) slower.push("api");
		}
		return { before, after, slower, faster, broken };
	});
};

const seconds = (value) =>
	value === undefined ? "–" : `${(value / 1000).toFixed(1)} s`;
const kb = (value) =>
	value === undefined ? "–" : `${Math.round(value / 1024)} KB`;
const count = (value) =>
	value === undefined ? "–" : String(Math.round(value));
const percent = (before, after) => {
	const change = Math.round(((after - before) / before) * 100);
	return `${change > 0 ? "+" : "−"}${Math.abs(change)} %`;
};

const timingSentence = (metric, before, after) => {
	const delta = Math.abs(after[metric] - before[metric]);
	const direction = after[metric] > before[metric] ? "later" : "sooner";
	const what =
		metric === "ready"
			? "shows what the visitor came for"
			: "the largest thing on screen appears";
	const range = `${seconds(before[metric])} → ${seconds(after[metric])}, ${percent(before[metric], after[metric])}`;
	return `${what} **${seconds(delta)} ${direction}** (${range})`;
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

const routeLines = ({ before, after, slower, faster, broken }) => {
	const title = `**${after.name}** \`${after.path}\``;
	if (broken) {
		return [
			`${title}: didn't show its content in ${after.failedRuns} of ${after.runs} loads.`,
		];
	}
	const lines = [];
	for (const [metrics, sign] of [
		[slower, 1],
		[faster, -1],
	]) {
		for (const metric of metrics) {
			if (metric === "ready" || metric === "lcp") {
				lines.push(`${title}: ${timingSentence(metric, before, after)}.`);
				const cause = metric === "lcp" && sign > 0 && lcpCause(before, after);
				if (cause) lines.push(cause);
			}
			if (metric === "js") {
				const delta = Math.abs(after.jsBytes - before.jsBytes);
				lines.push(
					`${title}: loads **${kb(delta)} ${sign > 0 ? "more" : "less"} JavaScript** before it is ready (${kb(before.jsBytes)} → ${kb(after.jsBytes)}, uncompressed).`,
				);
			}
			if (metric === "api") {
				const added = after.dataRequests.filter(
					(request) => !before.dataRequests.includes(request),
				);
				lines.push(
					`${title}: makes **new API calls** before it is ready: ${added.map((request) => `\`${request}\``).join(", ")}.`,
				);
			}
		}
	}
	return lines;
};

const headline = (rows) => {
	const slower = rows.filter((row) => row.slower.length || row.broken).length;
	const faster = rows.filter(
		(row) => row.faster.length && !row.slower.length && !row.broken,
	).length;
	const routes = (n) => `${n} route${n === 1 ? "" : "s"}`;
	if (!slower && !faster) return "no key route changed";
	return [slower && `${routes(slower)} slower`, faster && `${routes(faster)} faster`]
		.filter(Boolean)
		.join(", ");
};

const cell = (format, before, after) => {
	if (before === undefined || format(before) === format(after)) {
		return format(after);
	}
	return `${format(before)} → ${format(after)}`;
};

export const toMarkdown = (rows, docsUrl = "docs/key-routes.md") => {
	const changed = rows.filter(
		(row) => row.slower.length || row.faster.length || row.broken,
	);
	const unchanged = rows.length - changed.length;
	const lines = [MARKER, `### Cold start on key routes: ${headline(rows)}`, ""];
	for (const row of changed) lines.push(...routeLines(row), "");
	if (changed.length && unchanged) {
		lines.push(
			`The other ${unchanged} route${unchanged === 1 ? " is" : "s are"} within noise.`,
			"",
		);
	}
	lines.push(
		"<details><summary>All routes (median of 3 cold loads, phone on slow 4G)</summary>",
		"",
		"| Route | Ready | LCP | Server | JS | All bytes | Requests |",
		"| --- | --- | --- | --- | --- | --- | --- |",
	);
	for (const { before, after } of rows) {
		lines.push(
			`| ${after.name} | ${cell(seconds, before?.ready, after.ready)} | ${cell(seconds, before?.lcp, after.lcp)} | ${cell(seconds, before?.ttfb, after.ttfb)} | ${cell(kb, before?.jsBytes, after.jsBytes)} | ${cell(kb, before?.totalBytes, after.totalBytes)} | ${cell(count, before?.requests, after.requests)} |`,
		);
	}
	lines.push(
		"",
		"</details>",
		"",
		`Base → this PR. [What these numbers mean](${docsUrl})`,
	);
	return lines.join("\n");
};

const main = async ([basePath, headPath, docsUrl]) => {
	const [base, head] = await Promise.all(
		[basePath, headPath].map(async (path) =>
			JSON.parse(await readFile(path, "utf8")),
		),
	);
	console.log(toMarkdown(compare(base, head), docsUrl));
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	await main(process.argv.slice(2));
}
