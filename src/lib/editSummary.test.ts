import { describe, expect, it } from "vitest";

import type { MerchantActivityEvent } from "#lib/types.js";

import { summarizeEdits } from "./editSummary";

const event = (
	id: number,
	created_at: string,
	user?: [number, string],
): MerchantActivityEvent => ({
	id,
	type: "update",
	user_id: user?.[0],
	user_name: user?.[1],
	user_tip: undefined,
	created_at,
	updated_at: created_at,
});

describe("summarizeEdits", () => {
	it("is null for a place with no activity", () => {
		expect(summarizeEdits([])).toBeNull();
	});

	it("counts every edit and each person once", () => {
		const summary = summarizeEdits([
			event(3, "2026-11-17T02:02:23Z", [1, "Comino"]),
			event(2, "2026-03-09T08:12:50Z", [1, "Comino"]),
			event(1, "2022-10-09T09:41:43Z", [2, "inglev01"]),
		]);
		expect(summary).toEqual({
			edits: 3,
			people: 2,
			lastEditor: { id: 1, name: "Comino" },
		});
	});

	it("names the newest edit's author whatever the order", () => {
		const summary = summarizeEdits([
			event(1, "2022-10-09T09:41:43Z", [2, "inglev01"]),
			event(3, "2026-11-17T02:02:23Z", [1, "Comino"]),
		]);
		expect(summary?.lastEditor).toEqual({ id: 1, name: "Comino" });
	});

	it("counts an edit without an author but names nobody for it", () => {
		const summary = summarizeEdits([
			event(2, "2026-11-17T02:02:23Z"),
			event(1, "2022-10-09T09:41:43Z", [2, "inglev01"]),
		]);
		expect(summary).toEqual({ edits: 2, people: 1, lastEditor: undefined });
	});

	it("skips an edit whose date doesn't parse when picking the newest", () => {
		const summary = summarizeEdits([
			event(2, "not a date", [1, "Comino"]),
			event(1, "2022-10-09T09:41:43Z", [2, "inglev01"]),
		]);
		expect(summary?.lastEditor).toEqual({ id: 2, name: "inglev01" });
	});
});
