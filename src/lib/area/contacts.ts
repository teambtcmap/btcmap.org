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

const LNURL = /^lnurl1[a-z0-9]+$/i;
const LIGHTNING_ADDRESS = /^[^@\s/:]+@[^@\s/:]+\.[^@\s/:]+$/;

type AreaTip = { destination: string; type: TipType };

// Area managers type tip tags by hand and often put a value in the other
// tag (an LNURL in tips:url, a web link in tips:lightning_address), so the
// value decides how it's linked, not the key (#1733). Anything else is
// dropped, notably a BOLT11 invoice: payable once and long expired by the
// time it sits in a tag.
const readTip = (value: string | undefined): AreaTip | undefined => {
	if (!value) return undefined;
	const bare = value.replace(/^lightning:/i, "");
	if (LNURL.test(bare) || LIGHTNING_ADDRESS.test(bare)) {
		return { type: TipType.Address, destination: bare };
	}
	// A lightning: URI with nothing a wallet can pay again
	if (bare !== value) return undefined;
	// Only http(s): Tip opens a URL tip in a new tab
	const url = safeHttpUrl(value);
	return url ? { type: TipType.Url, destination: url } : undefined;
};

// The community's tip link: the Lightning address tag wins when both tags
// hold something usable
export const extractTip = (
	tags: Pick<AreaTags, "tips:lightning_address" | "tips:url">,
): AreaTip | undefined =>
	readTip(tags["tips:lightning_address"]) ?? readTip(tags["tips:url"]);
