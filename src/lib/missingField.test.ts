import { describe, expect, it } from "vitest";

import { shouldAskMissingField } from "#lib/missingField.js";

const loaded = { loading: false, failed: false };
const editUrl = "https://www.openstreetmap.org/edit?node=1";

describe("shouldAskMissingField", () => {
	it("asks on a place whose details are in", () => {
		expect(shouldAskMissingField({}, editUrl, loaded)).toBe(true);
	});

	it("waits for the details: a bulk-feed row has no hours or phone either", () => {
		expect(
			shouldAskMissingField({}, editUrl, { loading: true, failed: false }),
		).toBe(false);
	});

	// The map drawer keeps the bulk row when the details request fails
	it("doesn't ask when the details failed to load", () => {
		expect(
			shouldAskMissingField({}, editUrl, { loading: false, failed: true }),
		).toBe(false);
	});

	it("doesn't ask on a deleted place", () => {
		expect(
			shouldAskMissingField({ deleted_at: "2026-01-01" }, editUrl, loaded),
		).toBe(false);
	});

	// The place page's osmEditUrl is "" when the API has none
	it("doesn't ask without an edit link", () => {
		expect(shouldAskMissingField({}, "", loaded)).toBe(false);
	});
});
