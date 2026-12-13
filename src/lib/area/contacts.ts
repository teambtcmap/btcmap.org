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

// BIP21/321: an on-chain address or a BOLT12 offer (`lno=`) is reusable for
// every tip; a `lightning=` BOLT11 invoice is single-use (#1733), so a URI
// whose only target is one is dropped like a bare invoice.
const readBitcoinUri = (value: string): AreaTip | undefined => {
	let uri: URL;
	try {
		uri = new URL(value);
	} catch {
		return undefined;
	}
	if (uri.protocol !== "bitcoin:") return undefined;
	const reusable = Boolean(uri.pathname) || uri.searchParams.has("lno");
	return reusable ? { type: TipType.Uri, destination: value } : undefined;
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

// tips:uri, one tag the way merchants have payment:uri (#95): a `lightning:`
// or bare address/LNURL, a `bitcoin:` URI (BIP21/321) or https
const readUri = (value: string | undefined): AreaTip | undefined => {
	if (!value) return undefined;
	const trimmed = value.trim();
	const lightning = readLightning(trimmed);
	if (lightning) return lightning;
	const bitcoin = readBitcoinUri(trimmed);
	if (bitcoin) return bitcoin;
	const url = safeHttpUrl(trimmed);
	return url ? { type: TipType.Url, destination: url } : undefined;
};

// The community's tip link: tips:uri wins (#95), then the legacy pair, so
// nothing breaks while the tags are migrated
export const extractTip = (
	tags: Pick<AreaTags, "tips:uri" | "tips:lightning_address" | "tips:url">,
): AreaTip | undefined =>
	readUri(tags["tips:uri"]) ??
	readTip(tags["tips:lightning_address"]) ??
	readTip(tags["tips:url"]);
