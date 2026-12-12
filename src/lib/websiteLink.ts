import { sanitizeUrl } from "#lib/utils.js";

// A place's website tag (free-form OSM text) as a link and the host to show
// for it. Only http(s) counts as a website: sanitizeUrl also lets mailto: and
// tel: through, which have no host to show.
export type WebsiteLink = { href: string; host: string };

export const websiteLink = (
	raw: string | null | undefined,
): WebsiteLink | null => {
	const href = sanitizeUrl(raw ?? undefined);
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
// three after a short label before a two-letter country ending (co.uk,
// com.br). Taking a label too many only keeps more of the host visible; the
// domain is never shortened. An IPv4 address stays whole; URL parsing writes
// IPv6 in hex, so it has no dot to split at.
export const splitHost = (host: string): { prefix: string; domain: string } => {
	const labels = host.split(".");
	const isIp = labels.every((l) => /^\d+$/.test(l));
	const tld = labels.at(-1) ?? "";
	const second = labels.at(-2) ?? "";
	const kept =
		labels.length >= 3 && tld.length === 2 && second.length <= 3 ? 3 : 2;
	if (isIp || labels.length <= kept) return { prefix: "", domain: host };
	const domain = labels.slice(-kept).join(".");
	return { prefix: host.slice(0, host.length - domain.length), domain };
};
