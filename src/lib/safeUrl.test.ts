import { describe, expect, it } from "vitest";

import { safePaymentHref } from "./safeUrl";

describe("safePaymentHref", () => {
	it.each([
		"https://coinos.io/pay/someone",
		"http://example.com/pay",
		"lightning:tips@getalby.com",
		"bitcoin:bc1qexampleaddress",
		"mailto:pay@example.com",
	])("keeps payment-shaped %s", (url) => {
		expect(safePaymentHref(url)).toBe(url);
	});

	it.each([
		"javascript:alert(1)",
		"JavaScript:alert(1)",
		"data:text/html,<script>alert(1)</script>",
		"vbscript:msgbox(1)",
		"coinos.io/pay/someone",
		"",
		undefined,
	])("drops %s", (url) => {
		expect(safePaymentHref(url)).toBeUndefined();
	});
});
