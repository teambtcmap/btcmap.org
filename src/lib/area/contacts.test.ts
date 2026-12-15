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
		// Typed by hand: whitespace around a value is a slip, not part of it
		[
			"an address with spaces around it",
			{ "tips:lightning_address": ` ${ADDRESS}\n` },
			{ type: TipType.Address, destination: ADDRESS },
		],
	])(
		"links %s",
		(_label: string, tags: Parameters<typeof extractTip>[0], want: ReturnType<
			typeof extractTip
		>) => {
			expect(extractTip(tags)).toEqual(want);
		},
	);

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

describe("extractTip with tips:uri", () => {
	const BTC_ADDRESS = "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq";
	const BOLT12_OFFER =
		"lno1pqps7sjqpgtyzm3qv4uxzmtsd3jjqer9wd3hy6tsw35k7msjzfpy7nz5yqcnygrfdej82um5wf5k2uckyypwa3eyt44h6txtxquqh7lz5djge4afgfjn7k4rgrkuag0jsd5xvxg";
	// BIP352's silent-payment address: reusable, like an offer
	const SILENT_PAYMENT =
		"sp1qqgste7k9hx0qftg6qmwlkqtwuy6cycyavzmzj85c6qdfhjdpdjtdgqjuexzk6murw56suy3e0rd2cgqvycxttddwsvgxe2usfpxumr70xc9pkqwv";

	it.each([
		[
			"a bare Lightning address",
			{ "tips:uri": ADDRESS },
			{ type: TipType.Address, destination: ADDRESS },
		],
		[
			"a lightning: address",
			{ "tips:uri": `lightning:${ADDRESS}` },
			{ type: TipType.Address, destination: ADDRESS },
		],
		[
			"an LNURL",
			{ "tips:uri": `lightning:${LNURL}` },
			{ type: TipType.Address, destination: LNURL },
		],
		[
			"an on-chain BIP21 URI",
			{ "tips:uri": `bitcoin:${BTC_ADDRESS}?amount=0.001&label=BTC%20Map` },
			{
				type: TipType.Uri,
				destination: `bitcoin:${BTC_ADDRESS}?amount=0.001&label=BTC%20Map`,
			},
		],
		[
			"a BIP321 URI carrying a BOLT12 offer",
			{ "tips:uri": `bitcoin:?lno=${BOLT12_OFFER}` },
			{ type: TipType.Uri, destination: `bitcoin:?lno=${BOLT12_OFFER}` },
		],
		[
			"a BIP321 URI carrying a silent-payment address",
			{ "tips:uri": `bitcoin:?sp=${SILENT_PAYMENT}` },
			{ type: TipType.Uri, destination: `bitcoin:?sp=${SILENT_PAYMENT}` },
		],
		// BIP21's own example, a base58 address
		[
			"a legacy address",
			{ "tips:uri": "bitcoin:175tWpb8K1S7NmH4Zx6rewF9WQrcZv245W" },
			{
				type: TipType.Uri,
				destination: "bitcoin:175tWpb8K1S7NmH4Zx6rewF9WQrcZv245W",
			},
		],
		// As a QR code writes it
		[
			"an upper-case URI",
			{ "tips:uri": `BITCOIN:${BTC_ADDRESS.toUpperCase()}` },
			{
				type: TipType.Uri,
				destination: `bitcoin:${BTC_ADDRESS.toUpperCase()}`,
			},
		],
		[
			"a URI with spaces around it",
			{ "tips:uri": ` bitcoin:${BTC_ADDRESS} ` },
			{ type: TipType.Uri, destination: `bitcoin:${BTC_ADDRESS}` },
		],
		[
			"a web URL",
			{ "tips:uri": WEB_URL },
			{ type: TipType.Url, destination: WEB_URL },
		],
	])(
		"links %s",
		(_label: string, tags: Parameters<typeof extractTip>[0], want: ReturnType<
			typeof extractTip
		>) => {
			expect(extractTip(tags)).toEqual(want);
		},
	);

	it.each([
		// Single-use, like a bare invoice
		[
			"a BIP21 URI whose only target is a BOLT11 invoice",
			{ "tips:uri": `bitcoin:?lightning=${INVOICE}` },
		],
		["a bare invoice", { "tips:uri": `lightning:${INVOICE}` }],
		["an empty BOLT12 offer", { "tips:uri": "bitcoin:?lno=" }],
		["a bitcoin: URI with a space", { "tips:uri": `bitcoin: ${BTC_ADDRESS}` }],
		[
			"an empty-offer URI plus an invoice",
			{ "tips:uri": `bitcoin:?lno=&lightning=${INVOICE}` },
		],
		["a bitcoin: URI with nothing in it", { "tips:uri": "bitcoin:" }],
		// Only an address can stand before the `?` (BIP321)
		[
			"a bitcoin: URI with a word for an address",
			{ "tips:uri": "bitcoin:abc" },
		],
		[
			"a bitcoin: URI with a mixed-case address",
			{ "tips:uri": "bitcoin:bc1qAR0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq" },
		],
		["a BOLT12 offer that isn't one", { "tips:uri": "bitcoin:?lno=!!!" }],
		// A wallet must refuse the whole URI over a req- key it doesn't know
		// (BIP321), and a tip needs none
		[
			"a bitcoin: URI with a required parameter",
			{
				"tips:uri": `bitcoin:${BTC_ADDRESS}?req-somethingyoudontunderstand=50`,
			},
		],
		["a javascript: URL", { "tips:uri": "javascript:alert(1)" }],
		["an unknown scheme", { "tips:uri": "monero:4AdUndXHHZ" }],
		["free text", { "tips:uri": "ask at the bar" }],
	])("shows no tip for %s", (_label, tags) => {
		expect(extractTip(tags)).toBeUndefined();
	});

	it("strips a single-use invoice but keeps the reusable target", () => {
		expect(
			extractTip({
				"tips:uri": `bitcoin:${BTC_ADDRESS}?amount=0.001&lightning=${INVOICE}`,
			}),
		).toEqual({
			type: TipType.Uri,
			destination: `bitcoin:${BTC_ADDRESS}?amount=0.001`,
		});
		expect(
			extractTip({
				"tips:uri": `bitcoin:?lightning=${INVOICE}&lno=${BOLT12_OFFER}`,
			}),
		).toEqual({
			type: TipType.Uri,
			destination: `bitcoin:?lno=${BOLT12_OFFER}`,
		});
	});

	it("prefers tips:uri over the legacy tags", () => {
		expect(
			extractTip({
				"tips:uri": `bitcoin:${BTC_ADDRESS}`,
				"tips:lightning_address": ADDRESS,
				"tips:url": WEB_URL,
			}),
		).toEqual({ type: TipType.Uri, destination: `bitcoin:${BTC_ADDRESS}` });
	});

	it("falls back to the legacy tags when tips:uri is unusable", () => {
		expect(
			extractTip({
				"tips:uri": "javascript:alert(1)",
				"tips:lightning_address": ADDRESS,
				"tips:url": WEB_URL,
			}),
		).toEqual({ type: TipType.Address, destination: ADDRESS });
	});
});
