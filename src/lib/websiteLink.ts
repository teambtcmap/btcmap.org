import { sanitizeUrl } from "#lib/utils.js";

// A place's website tag (free-form OSM text) as a link and the host to show
// for it. Only http(s) counts as a website: sanitizeUrl also lets mailto: and
// tel: through, which have no host to show.
export type WebsiteLink = { href: string; host: string };

export const websiteLink = (raw: string | undefined): WebsiteLink | null => {
	const href = sanitizeUrl(raw);
	if (!href) return null;
	// sanitizeUrl returns only what it could parse
	const { protocol, hostname } = new URL(href);
	if (protocol !== "http:" && protocol !== "https:") return null;
	const host = hostname.replace(/^www\./, "");
	return host ? { href, host } : null;
};

// A host in two parts for cutting in the middle: `domain` is the site the
// link goes to, kept whole; `prefix` is everything in front of it, which may
// be cut. Without a public-suffix list the domain is the last two labels, or
// three after a label of up to three letters before a two-letter country
// ending (co.uk, com.br). Taking a label too many only keeps more of the host
// visible. Taking one too few happens under the longer endings people
// register below (pisa.it, gouv.fr, govt.nz): there the front of the real
// domain may be cut, while the ending still shows. An IPv4 address stays
// whole; URL parsing writes IPv6 in hex, so it has no dot to split at.
// A final dot (the DNS root, kept by URL parsing) is not a label: it stays on
// the domain, so `evil.com.` is kept whole rather than only `com.`.
export const splitHost = (host: string): { prefix: string; domain: string } => {
	const root = host.endsWith(".") ? "." : "";
	const labels = (root ? host.slice(0, -1) : host).split(".");
	const isIp = labels.every((l) => /^\d+$/.test(l));
	const tld = labels.at(-1) ?? "";
	const secondLevel = labels.at(-2) ?? "";
	const domainLabels =
		labels.length >= 3 && tld.length === 2 && secondLevel.length <= 3 ? 3 : 2;
	if (isIp || labels.length <= domainLabels)
		return { prefix: "", domain: host };
	const domain = labels.slice(-domainLabels).join(".") + root;
	return { prefix: host.slice(0, host.length - domain.length), domain };
};
