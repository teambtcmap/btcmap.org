import { describe, expect, it } from "vitest";

import {
	commentAnchorFromHash,
	commentDomId,
	opensComments,
} from "./commentPermalink";

describe("commentDomId", () => {
	it("builds the DOM id for a comment", () => {
		expect(commentDomId(123)).toBe("comment-123");
	});
});

describe("commentAnchorFromHash", () => {
	it("parses a comment permalink hash into its DOM id", () => {
		expect(commentAnchorFromHash("#comment-123")).toBe("comment-123");
	});

	it("ignores the existing #comments tab deep-link", () => {
		expect(commentAnchorFromHash("#comments")).toBeNull();
	});

	it("ignores an empty hash", () => {
		expect(commentAnchorFromHash("")).toBeNull();
	});

	it("ignores a bare #comment- prefix without an id", () => {
		expect(commentAnchorFromHash("#comment-")).toBeNull();
	});

	it("ignores non-numeric ids", () => {
		expect(commentAnchorFromHash("#comment-12abc")).toBeNull();
		expect(commentAnchorFromHash("#comment-abc")).toBeNull();
	});

	it("ignores unrelated hashes", () => {
		expect(commentAnchorFromHash("#panel-activity")).toBeNull();
	});

	it("requires the pattern to span the whole hash", () => {
		// pins the regex's left anchor: a valid-looking suffix is not enough
		expect(commentAnchorFromHash("##comment-1")).toBeNull();
	});

	it("is case-sensitive", () => {
		expect(commentAnchorFromHash("#Comment-1")).toBeNull();
	});
});

describe("opensComments", () => {
	it("opens the Comments tab for the tab link and for a comment permalink", () => {
		expect(opensComments("#comments")).toBe(true);
		expect(opensComments("#comment-42")).toBe(true);
	});

	it("leaves the tabs alone for any other hash", () => {
		expect(opensComments("")).toBe(false);
		expect(opensComments("#panel-activity")).toBe(false);
		expect(opensComments("#comment-")).toBe(false);
	});
});
