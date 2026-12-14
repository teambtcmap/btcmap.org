import { get } from "svelte/store";

import type { BoostFunnelData, BoostSource } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { boost } from "#lib/store.js";
import type { Place } from "#lib/types.js";
import { isBoosted } from "#lib/utils.js";

// The durations the boost flow offers: what each costs, and how many days
// the API books for it
export const BOOST_DURATIONS = [
	{ months: 1, sats: 5000, days: 30 },
	{ months: 3, sats: 10000, days: 90 },
	{ months: 12, sats: 30000, days: 365 },
] as const;

export type BoostDuration = (typeof BOOST_DURATIONS)[number];
export type BoostMonths = BoostDuration["months"];

// Opens the boost flow for a place without counting a press: a map drawer
// opened straight on its boost view (a ?view=boost link, a reload, Back)
export function openBoostFlow(place: Place, source: BoostSource): void {
	boost.set({
		id: place.id,
		name: place.name || "",
		// An active boost's end, so the new one extends it
		boost: isBoosted(place) ? place.boosted_until || "" : "",
		source,
	});
}

// A press of a Boost button. One per opening of the flow for a place: the
// area drawer's button stays clickable beside the open modal
export function startBoost(place: Place, source: BoostSource): void {
	if (get(boost)?.id === place.id) return;
	trackEvent("boost_click", { source });
	openBoostFlow(place, source);
}

// The invoice part of one boost flow's funnel. boost_success fires once per
// invoice: the payment poller calls back on every paid answer until the
// flow finishes, and again after a failed finish
export function boostFunnel() {
	// What the open invoice was asked for, until its payment is reported
	let requested: BoostFunnelData | undefined;
	return {
		invoiceRequested(data: BoostFunnelData) {
			requested = data;
			trackEvent("boost_invoice_click", data);
		},
		invoiceFailed(error: unknown) {
			if (requested) trackFailure("boost_invoice_failure", requested, error);
		},
		paid() {
			if (!requested) return;
			trackEvent("boost_success", requested);
			requested = undefined;
		},
	};
}
