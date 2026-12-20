import { describe, expect, it } from "vitest";

import { fitTextarea, measureTextarea } from "./textareaGrow.js";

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

describe("fitTextarea rounding", () => {
	it("doesn't scroll when scrollHeight rounds up past exactly maxRows", () => {
		// 6 lines of 23.5px round to 141 + padding: half a pixel over the cap
		const fit = fitTextarea(
			{
				scrollHeight: 6 * 23.5 + 24 + 0.5,
				lineHeight: 23.5,
				paddingY: 24,
				borderY: 4,
			},
			3,
			6,
		);
		expect(fit.overflows).toBe(false);
	});
});

describe("measureTextarea", () => {
	const style = {
		lineHeight: "24px",
		fontSize: "16px",
		paddingTop: "12px",
		paddingBottom: "12px",
		borderTopWidth: "2px",
		borderBottomWidth: "2px",
	};

	it("reads the line height, padding and border in px", () => {
		expect(measureTextarea(style, 120)).toEqual({
			scrollHeight: 120,
			lineHeight: 24,
			paddingY: 24,
			borderY: 4,
		});
	});

	it("falls back to 1.2 times the font size for line-height: normal", () => {
		expect(
			measureTextarea({ ...style, lineHeight: "normal" }, 120).lineHeight,
		).toBe(19.2);
	});
});
