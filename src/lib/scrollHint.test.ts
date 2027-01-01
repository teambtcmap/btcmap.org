import { describe, expect, it } from "vitest";

import { hasMoreBelow } from "./scrollHint";

describe("hasMoreBelow", () => {
	it("is false when the content fits", () => {
		expect(
			hasMoreBelow({ scrollTop: 0, clientHeight: 400, scrollHeight: 400 }),
		).toBe(false);
	});

	it("is true when content is hidden below the edge", () => {
		expect(
			hasMoreBelow({ scrollTop: 0, clientHeight: 400, scrollHeight: 480 }),
		).toBe(true);
	});

	it("is false when only the bottom padding is hidden", () => {
		expect(
			hasMoreBelow({ scrollTop: 0, clientHeight: 400, scrollHeight: 424 }),
		).toBe(false);
	});

	it("is false at the end, also with a fractional or overscrolled offset", () => {
		expect(
			hasMoreBelow({ scrollTop: 79.5, clientHeight: 400, scrollHeight: 480 }),
		).toBe(false);
		expect(
			hasMoreBelow({ scrollTop: 95, clientHeight: 400, scrollHeight: 480 }),
		).toBe(false);
	});
});
