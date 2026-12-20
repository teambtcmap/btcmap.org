// Compares two measure.mjs results, base and head, route by route. Prints a
// Markdown table and exits 1 when head breaks a budget. See docs/key-routes.md.
//
//   node scripts/cold-start/compare.mjs base.json head.json
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// A budget fails the check; a warning only shows in the table. Timings come
// from emulated throttling but still wobble on shared CI machines, so their
// budget leaves room for noise. Bytes don't wobble; they are uncompressed
// (vite preview doesn't compress), about three times what Netlify sends.
const TIMING = { failRatio: 0.25, failMs: 1000, warnRatio: 0.1, warnMs: 300 };
export const BUDGETS = {
	// The content the visitor came for, and the largest thing on screen: a
	// lead photo that loads late keeps ready but moves LCP
	ready: TIMING,
	lcp: TIMING,
	jsBytes: { failBytes: 20 * 1024 },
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
const normalizeRequest = (request) => request.replace(/\/\d+(?=\/|$)/g, "/:id");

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
		ttfb: pick((sample) => sample.ttfb),
		jsBytes: pick((sample) => sample.bytes.js),
		totalBytes: pick(total),
		requests: pick((sample) => sample.requests),
		dataRequests: [
			...new Set(ok.flatMap((sample) => sample.dataRequests.map(normalizeRequest))),
		].sort(),
	};
};

const timingVerdict = (budget, base, head) => {
	const delta = head - base;
	const { failRatio, failMs, warnRatio, warnMs } = budget;
	if (delta > failMs && delta > base * failRatio) return "fail";
	if (delta > warnMs && delta > base * warnRatio) return "warn";
	return "ok";
};

export const compare = (base, head) => {
	const baseRoutes = new Map(base.routes.map((route) => [route.name, summarize(route)]));
	return head.routes.map((route) => {
		const after = summarize(route);
		const before = baseRoutes.get(route.name);
		const problems = [];
		const warnings = [];
		if (after.failedRuns) {
			problems.push(`${after.failedRuns} of ${after.runs} runs never got ready`);
		}
		if (before && !before.failedRuns && !after.failedRuns) {
			for (const metric of ["ready", "lcp"]) {
				const verdict = timingVerdict(BUDGETS[metric], before[metric], after[metric]);
				const label = metric === "lcp" ? "LCP" : metric;
				if (verdict === "fail") problems.push(`${label} got slower`);
				if (verdict === "warn") warnings.push(`${label} got slower`);
			}
			if (after.jsBytes - before.jsBytes > BUDGETS.jsBytes.failBytes) {
				problems.push("more JavaScript before ready");
			}
			const newRequests = after.dataRequests.filter(
				(request) => !before.dataRequests.includes(request),
			);
			if (newRequests.length) {
				warnings.push(`new API calls: ${newRequests.join(", ")}`);
			}
		}
		return { before, after, problems, warnings };
	});
};

const ms = (value) => (value === undefined ? "–" : `${(value / 1000).toFixed(2)} s`);
const kb = (value) => (value === undefined ? "–" : `${Math.round(value / 1024)} KB`);
const count = (value) => (value === undefined ? "–" : String(Math.round(value)));

const cell = (format, before, after) => {
	if (before === undefined) return format(after);
	const delta = after - before;
	const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
	return `${format(before)} → ${format(after)} (${sign}${format(Math.abs(delta))})`;
};

export const toMarkdown = (rows) => {
	const lines = [
		"| Route | Ready | LCP | Server (TTFB) | JS | All bytes | Requests | |",
		"| --- | --- | --- | --- | --- | --- | --- | --- |",
	];
	for (const { before, after, problems, warnings } of rows) {
		const status = problems.length ? "❌" : warnings.length ? "⚠️" : "✅";
		lines.push(
			`| [${after.name}](${after.path}) | ${cell(ms, before?.ready, after.ready)} | ${cell(ms, before?.lcp, after.lcp)} | ${cell(ms, before?.ttfb, after.ttfb)} | ${cell(kb, before?.jsBytes, after.jsBytes)} | ${cell(kb, before?.totalBytes, after.totalBytes)} | ${cell(count, before?.requests, after.requests)} | ${status} |`,
		);
	}
	const notes = rows.flatMap(({ after, problems, warnings }) => [
		...problems.map((problem) => `- ❌ **${after.name}**: ${problem}`),
		...warnings.map((warning) => `- ⚠️ **${after.name}**: ${warning}`),
	]);
	return [...lines, ...(notes.length ? ["", ...notes] : [])].join("\n");
};

const main = async ([basePath, headPath]) => {
	const [base, head] = await Promise.all(
		[basePath, headPath].map(async (path) => JSON.parse(await readFile(path, "utf8"))),
	);
	const rows = compare(base, head);
	console.log(toMarkdown(rows));
	if (rows.some((row) => row.problems.length)) process.exitCode = 1;
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	await main(process.argv.slice(2));
}
