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

const BITCOIN_ADDRESS_PATTERN = /^[a-z0-9]+$/i;

// BIP21/321: an on-chain address or a BOLT12 offer (`lno=`) is reusable for
// every tip. A `lightning=` BOLT11 invoice is single-use (#1733), so it is
// stripped: a wallet that prefers it would pay one dead invoice. What is
// left must still have a target, or the URI is dropped.
const readBitcoinUri = (value: string): AreaTip | undefined => {
	if (!/^bitcoin:/i.test(value) || /\s/.test(value)) return undefined;
	const rest = value.slice("bitcoin:".length);
	const split = rest.indexOf("?");
	const target = split === -1 ? rest : rest.slice(0, split);
	const query = split === -1 ? "" : rest.slice(split + 1);
	const params = query
		.split("&")
		.filter((param) => param && !/^lightning=/i.test(param));
	const hasOffer = params.some((param) => /^lno=./i.test(param));
	const hasAddress = BITCOIN_ADDRESS_PATTERN.test(target);
	if (!hasAddress && !(target === "" && hasOffer)) return undefined;
	const kept = params.length ? `?${params.join("&")}` : "";
	return { type: TipType.Uri, destination: `bitcoin:${target}${kept}` };
};

// Legacy tags: area managers type them by hand and often put a value in the
// other tag (an LNURL in tips:url, a web link in tips:lightning_address), so
// the value decides how it's linked, not the key (#1733).
const readTip = (value: string | undefined): AreaTip | undefined => {
	if (!value) return undefined;
	const trimmed = value.trim();
	const lightning = readLightning(trimmed);
	if (lightning) return lightning;
	// Only http(s): Tip opens a URL tip in a new tab
	const url = safeHttpUrl(trimmed);
	return url ? { type: TipType.Url, destination: url } : undefined;
};

// tips:uri, one tag the way merchants have payment:uri (#95): a `bitcoin:`
// URI (BIP21/321), or what the legacy tags take (lightning: address or
// LNURL, https)
const readUri = (value: string | undefined): AreaTip | undefined => {
	if (!value) return undefined;
	const trimmed = value.trim();
	return readBitcoinUri(trimmed) ?? readTip(trimmed);
};

// The community's tip link: tips:uri wins (#95), then the legacy pair, so
// nothing breaks while the tags are migrated
export const extractTip = (
	tags: Pick<AreaTags, "tips:uri" | "tips:lightning_address" | "tips:url">,
): AreaTip | undefined =>
	readUri(tags["tips:uri"]) ??
	readTip(tags["tips:lightning_address"]) ??
	readTip(tags["tips:url"]);
