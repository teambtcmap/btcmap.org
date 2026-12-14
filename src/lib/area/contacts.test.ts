import { describe, expect, it } from "vitest";

import { TipType } from "#lib/types.js";

import { extractTip } from "./contacts";

const ADDRESS = "tips@getalby.com";
const LNURL = "LNURL1DP68GURN8GHJ7AMPD3KX2AR0VEEKZAR0WDEJ7";
// A BOLT11 invoice: payable once, and long expired by the time it's a tag
const INVOICE = "lnbc1p3axxdfpp58amlatrycnwx5cjanvdvqxmdpqxqyjw5q9q7sqqq";
const WEB_URL = "https://geyser.fund/project/btcmap";

describe("extractTip", () => {
	it.each([
		// The tag each value was meant for
		[
			"a Lightning address",
			{ "tips:lightning_address": ADDRESS },
			{ type: TipType.Address, destination: ADDRESS },
		],
		[
			"an LNURL as address",
			{ "tips:lightning_address": LNURL },
			{ type: TipType.Address, destination: LNURL },
		],
		[
			"a web URL as url",
			{ "tips:url": WEB_URL },
			{ type: TipType.Url, destination: WEB_URL },
		],
		// The value decides, not the key (#1733)
		[
			"a Lightning address in tips:url",
			{ "tips:url": ADDRESS },
			{ type: TipType.Address, destination: ADDRESS },
		],
		[
			"an LNURL in tips:url",
			{ "tips:url": LNURL },
			{ type: TipType.Address, destination: LNURL },
		],
		[
			"a web URL in tips:lightning_address",
			{ "tips:lightning_address": WEB_URL },
			{ type: TipType.Url, destination: WEB_URL },
		],
		[
			"a lightning: prefixed address",
			{ "tips:lightning_address": `lightning:${ADDRESS}` },
			{ type: TipType.Address, destination: ADDRESS },
		],
	])("links %s", (_label, tags, want) => {
		expect(extractTip(tags)).toEqual(want);
	});

	it.each([
		["an invoice in tips:url", { "tips:url": INVOICE }],
		[
			"an invoice in tips:lightning_address",
			{ "tips:lightning_address": INVOICE },
		],
		[
			"a lightning: prefixed invoice",
			{ "tips:lightning_address": `lightning:${INVOICE}` },
		],
		["a javascript: URL", { "tips:url": "javascript:alert(1)" }],
		// Only http(s) becomes a web link: Tip opens it in a new tab
		[
			"a bitcoin: URI carrying an invoice",
			{ "tips:url": `bitcoin:bc1qexampleaddress?lightning=${INVOICE}` },
		],
		["a mailto: link", { "tips:url": "mailto:tips@example.com" }],
		["a URL without a scheme", { "tips:url": "geyser.fund/project/btcmap" }],
		["free text as address", { "tips:lightning_address": "ask at the bar" }],
		[
			"a lightning: prefix on free text",
			{ "tips:url": "lightning:ask at the bar" },
		],
		["no tip tags", {}],
	])("shows no tip for %s", (_label, tags) => {
		expect(extractTip(tags)).toBeUndefined();
	});

	it("prefers the Lightning address when both tags are usable", () => {
		expect(
			extractTip({ "tips:lightning_address": ADDRESS, "tips:url": WEB_URL }),
		).toEqual({ type: TipType.Address, destination: ADDRESS });
	});

	it("falls back to tips:url when the address tag is unusable", () => {
		expect(
			extractTip({ "tips:lightning_address": INVOICE, "tips:url": WEB_URL }),
		).toEqual({ type: TipType.Url, destination: WEB_URL });
	});
});
