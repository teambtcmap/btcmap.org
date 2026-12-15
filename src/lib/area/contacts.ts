import { safeHttpUrl } from "#lib/safeUrl.js";
import type { AreaContacts, AreaTags } from "#lib/types.js";
import { AREA_CONTACT_KEYS, TipType } from "#lib/types.js";

// Lift the 22 `contact:*` string tags into one typed object so consumers
// stop spelling `area["contact:satlantis"]` at every read site. Shared by
// the SSR area bundle (areaSectionLoad) and the communities-map popups.
export const extractContacts = (tags: AreaTags): AreaContacts => {
	const contacts: AreaContacts = {};
	for (const key of AREA_CONTACT_KEYS) {
		const value = tags[`contact:${key}`];
		if (typeof value === "string" && value) {
			contacts[key] = value;
		}
	}
	return contacts;
};

const LNURL_PATTERN = /^lnurl1[a-z0-9]+$/i;
const LIGHTNING_ADDRESS_PATTERN = /^[^@\s/:]+@[^@\s/:]+\.[^@\s/:]+$/;

type AreaTip = { destination: string; type: TipType };

// A Lightning address or LNURL, with or without the `lightning:` scheme
const readLightning = (value: string): AreaTip | undefined => {
	const bare = value.replace(/^lightning:/i, "");
	if (LNURL_PATTERN.test(bare) || LIGHTNING_ADDRESS_PATTERN.test(bare)) {
		return { type: TipType.Address, destination: bare };
	}
	return undefined;
};

// What BIP321 allows before the `?`: a base58 P2PKH or P2SH address, or a
// bech32(m) segwit one, in one case
const BITCOIN_ADDRESS_PATTERN =
	/^(?:[13][1-9A-HJ-NP-Za-km-z]{25,33}|bc1[02-9ac-hj-np-z]{11,71}|BC1[02-9AC-HJ-NP-Z]{11,71})$/;
// A payment instruction that stays valid for every tip: a BOLT12 offer, a
// silent-payment (BIP352) or a private-payment (BIP351) address. Its key is
// the format's prefix, so the value starts with it: lno1…, sp1…, pay1…
const REUSABLE_INSTRUCTION_PATTERN =
	/^(?:lno=lno1|sp=sp1|pay=pay1)[02-9ac-hj-np-z]+$/i;

// BIP21/321: an on-chain address, or with none, a reusable payment
// instruction. A `lightning=` BOLT11 invoice is single-use (#1733), so it is
// stripped: a wallet that prefers it would pay one dead invoice. A `req-`
// parameter makes a wallet that doesn't know it refuse the whole URI, and a
// tip needs none, so such a URI is dropped, like one left with no target.
const readBitcoinUri = (value: string): AreaTip | undefined => {
	if (!/^bitcoin:/i.test(value) || /\s/.test(value)) return undefined;
	const rest = value.slice("bitcoin:".length);
	const queryStart = rest.indexOf("?");
	const address = queryStart === -1 ? rest : rest.slice(0, queryStart);
	const params = (queryStart === -1 ? "" : rest.slice(queryStart + 1))
		.split("&")
		.filter((param) => param && !/^lightning=/i.test(param));
	if (params.some((param) => /^req-/i.test(param))) return undefined;
	const hasTarget =
		BITCOIN_ADDRESS_PATTERN.test(address) ||
		(address === "" &&
			params.some((param) => REUSABLE_INSTRUCTION_PATTERN.test(param)));
	if (!hasTarget) return undefined;
	const query = params.length ? `?${params.join("&")}` : "";
	return { type: TipType.Uri, destination: `bitcoin:${address}${query}` };
};

// A Lightning address or LNURL, or a web link: what the legacy tags take.
// Area managers type them by hand and often put a value in the other tag (an
// LNURL in tips:url, a web link in tips:lightning_address), so the value
// decides how it's linked, not the key (#1733).
const readLightningOrWeb = (value: string): AreaTip | undefined => {
	const lightning = readLightning(value);
	if (lightning) return lightning;
	// Only http(s): Tip opens a URL tip in a new tab
	const url = safeHttpUrl(value);
	return url ? { type: TipType.Url, destination: url } : undefined;
};

// tips:uri, one tag the way merchants have payment:uri (#95): a `bitcoin:`
// URI (BIP21/321), or what the legacy tags take
const readUri = (value: string): AreaTip | undefined =>
	readBitcoinUri(value) ?? readLightningOrWeb(value);

// Tags are typed by hand: whitespace around a value is a slip, not part of it
const readTag = (
	value: string | undefined,
	read: (value: string) => AreaTip | undefined,
): AreaTip | undefined => {
	const trimmed = value?.trim();
	return trimmed ? read(trimmed) : undefined;
};

// The community's tip link: tips:uri wins (#95), then the legacy pair, so
// nothing breaks while the tags are migrated
export const extractTip = (
	tags: Pick<AreaTags, "tips:uri" | "tips:lightning_address" | "tips:url">,
): AreaTip | undefined =>
	readTag(tags["tips:uri"], readUri) ??
	readTag(tags["tips:lightning_address"], readLightningOrWeb) ??
	readTag(tags["tips:url"], readLightningOrWeb);
