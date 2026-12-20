import { describe, expect, it } from "vitest";

import { COMMENT_FIELD_ORDER, validateComment } from "./commentValidation";

describe("validateComment", () => {
	it("takes any text", () => {
		expect(validateComment({ comment: "Paid with Lightning" })).toEqual({});
	});

	it("refuses an empty or blank comment", () => {
		expect(validateComment({ comment: "" })).toEqual({ comment: "required" });
		expect(validateComment({ comment: "  \n\t" })).toEqual({
			comment: "required",
		});
	});

	it("orders its one field", () => {
		expect(COMMENT_FIELD_ORDER).toEqual(["comment"]);
	});
});
