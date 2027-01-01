import { describe, expect, it } from "vitest";

import { issueDescription } from "#lib/issueDescription.js";

describe("issueDescription", () => {
	it("maps fixed issue codes to their maintain i18n keys", () => {
		expect(issueDescription("missing_icon")).toEqual({
			key: "maintain.issueMissingIcon",
		});
		expect(issueDescription("not_verified")).toEqual({
			key: "maintain.issueNotVerified",
		});
		expect(issueDescription("outdated")).toEqual({
			key: "maintain.issueOutdated",
		});
		expect(issueDescription("outdated_soon")).toEqual({
			key: "maintain.issueOutdatedSoon",
		});
	});

	it("keeps the full code as values for prefixed tag issues", () => {
		expect(issueDescription("invalid_tag_value:survey:date")).toEqual({
			key: "maintain.issueInvalidTagValue",
			values: { code: "invalid_tag_value:survey:date" },
		});
		expect(issueDescription("misspelled_tag_name:payment:lighting")).toEqual({
			key: "maintain.issueMisspelledTagName",
			values: { code: "misspelled_tag_name:payment:lighting" },
		});
	});

	it("returns null for unknown codes", () => {
		expect(issueDescription("unknown")).toBeNull();
	});
});
