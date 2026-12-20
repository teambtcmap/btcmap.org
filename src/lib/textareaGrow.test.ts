import { describe, expect, it } from "vitest";

import { fitTextarea } from "./textareaGrow.js";

// 24px lines, p-3 (12px top and bottom), border-2 (2px top and bottom)
const metrics = (lines: number) => ({
	scrollHeight: lines * 24 + 24,
	lineHeight: 24,
	paddingY: 24,
	borderY: 4,
});

describe("fitTextarea", () => {
	it("keeps the starting rows for short text", () => {
		expect(fitTextarea(metrics(1), 3, 6)).toEqual({
			height: 100,
			overflows: false,
		});
	});

	it("grows one line at a time with the text", () => {
		expect(fitTextarea(metrics(4), 3, 6).height).toBe(124);
		expect(fitTextarea(metrics(6), 3, 6)).toEqual({
			height: 172,
			overflows: false,
		});
	});

	it("stops at maxRows and scrolls past it", () => {
		expect(fitTextarea(metrics(20), 3, 6)).toEqual({
			height: 172,
			overflows: true,
		});
	});

	it("never goes below the starting rows when maxRows is smaller", () => {
		expect(fitTextarea(metrics(5), 3, 2)).toEqual({
			height: 100,
			overflows: true,
		});
	});
});
