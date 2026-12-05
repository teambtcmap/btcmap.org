import { describe, expect, it, vi } from "vitest";

import {
	parseVerifyAnswer,
	verifyLocationHref,
	verifyPrefill,
} from "./verifyLocation";

vi.mock("$app/paths", () => ({
	resolve: (path: string) => `/base${path}`,
}));

describe("verifyLocationHref", () => {
	it("links the page under the app's base path", () => {
		expect(verifyLocationHref("123")).toBe("/base/verify-location?id=123");
	});

	it("encodes an OSM-style id", () => {
		expect(verifyLocationHref("node:123")).toBe(
			"/base/verify-location?id=node%3A123",
		);
	});

	// #1620: the drawer's "still accepts bitcoin?" answer rides along
	it("carries the drawer's answer", () => {
		expect(verifyLocationHref("123", "no")).toBe(
			"/base/verify-location?id=123&answer=no",
		);
	});
});

describe("parseVerifyAnswer", () => {
	it("reads yes and no", () => {
		expect(parseVerifyAnswer("yes")).toBe("yes");
		expect(parseVerifyAnswer("no")).toBe("no");
	});

	it("ignores a missing or unknown answer", () => {
		expect(parseVerifyAnswer(null)).toBeUndefined();
		expect(parseVerifyAnswer("")).toBeUndefined();
		expect(parseVerifyAnswer("YES")).toBeUndefined();
		expect(parseVerifyAnswer("maybe")).toBeUndefined();
	});
});

describe("verifyPrefill", () => {
	const noLongerAccepts = "No longer accepts bitcoin.";

	it("ticks the information-is-correct box on yes", () => {
		expect(verifyPrefill("yes", noLongerAccepts)).toEqual({ accurate: true });
	});

	it("starts the changes with the answer on no", () => {
		expect(verifyPrefill("no", noLongerAccepts)).toEqual({
			changes: noLongerAccepts,
		});
	});

	it("leaves the form alone without an answer", () => {
		expect(verifyPrefill(undefined, noLongerAccepts)).toEqual({});
	});
});
