import type { Place } from "#lib/types.js";
import { buildMetaDescription, formatLongDate } from "#lib/utils.js";

// What the merchant page tells search engines and link previews about a
// place: its one URL, and a description built from its own data.

// Description length cap, as on the country and community pages
const MAX_DESCRIPTION = 200;

type Translate = (key: string, values?: Record<string, string>) => string;

type MerchantMetaPlace = Pick<
	Place,
	| "address"
	| "verified_at"
	| "deleted_at"
	| "osm:payment:lightning"
	| "osm:payment:onchain"
	| "osm:payment:lightning_contactless"
>;

// A place answers at /merchant/<id> and at /merchant/<osm type>:<osm id>;
// both name the numeric one as canonical.
export const merchantCanonicalUrl = (id: Place["id"]): string =>
	`https://btcmap.org/merchant/${id}`;

// Same methods, same order as the page's payment pills
const PAYMENT_METHODS = [
	["osm:payment:lightning", "payment.lightning"],
	["osm:payment:onchain", "payment.onchain"],
	["osm:payment:lightning_contactless", "payment.contactless"],
] as const;

export const merchantMetaDescription = (
	place: MerchantMetaPlace,
	name: string,
	t: Translate,
	locale: string | null | undefined,
): string => {
	if (place.deleted_at) {
		return buildMetaDescription(
			null,
			t("meta.merchantDescriptionDeleted", { name }),
			MAX_DESCRIPTION,
		);
	}

	const methods = PAYMENT_METHODS.filter(([tag]) => place[tag] === "yes").map(
		([, label]) => t(label),
	);
	const sentences = [
		methods.length > 0
			? t("meta.merchantDescription", { name, methods: methods.join(", ") })
			: t("meta.merchantDescriptionNoMethods", { name }),
	];

	const address = place.address?.trim().replace(/\.+$/, "");
	if (address) {
		sentences.push(t("meta.merchantDescriptionAddress", { address }));
	}

	const verified = formatLongDate(place.verified_at, locale);
	if (verified) {
		sentences.push(t("meta.merchantDescriptionVerified", { date: verified }));
	}

	return buildMetaDescription(null, sentences.join(" "), MAX_DESCRIPTION);
};
