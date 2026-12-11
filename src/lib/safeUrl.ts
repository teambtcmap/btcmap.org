// Externally-sourced values are untrusted, so a field destined for a
// resource URL (a Nostr kind:0 picture into <img src>, an area's
// icon:square into a favicon <link href>) must be a real http(s) URL.
// Reject javascript:, data:, and anything unparseable rather than handing
// it to the DOM. Deliberately dependency-free so any chunk can import it
// without dragging feature code along.
export function safeHttpUrl(value: string | null | undefined): string | null {
	if (!value) return null;
	try {
		const { protocol } = new URL(value);
		return protocol === "http:" || protocol === "https:" ? value : null;
	} catch {
		return null;
	}
}

// A payment or tip link (a place's payment:uri, a community's tip URL) comes
// from a free-form tag, so it can contain anything, including a javascript: /
// data: / vbscript: URL that would execute on click. Only render it when the
// scheme is on a small allowlist of payment-shaped URIs.
const SAFE_PAYMENT_SCHEMES = new Set([
	"http:",
	"https:",
	"lightning:",
	"bitcoin:",
	"mailto:",
]);

export function safePaymentHref(raw: string | undefined): string | undefined {
	if (!raw) return undefined;
	try {
		const parsed = new URL(raw);
		return SAFE_PAYMENT_SCHEMES.has(parsed.protocol.toLowerCase())
			? raw
			: undefined;
	} catch {
		return undefined;
	}
}
