import axios from "axios";
import type { Writable } from "svelte/store";
import { get } from "svelte/store";

import type { BoostSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import { updateMerchantHash } from "#lib/merchantDrawerHash.js";
import { getPlaceDetails } from "#lib/placeDetails.js";
import { boost } from "#lib/store.js";
import type { Boost, Place } from "#lib/types.js";
import { errToast } from "#lib/utils.js";

export function isBoosted(merchant: Place | null): boolean {
	return !!(
		merchant?.boosted_until && Date.parse(merchant.boosted_until) > Date.now()
	);
}

export function clearBoostState(): void {
	boost.set(undefined);
}

// The drawers the boost flow opens from
type DrawerBoostSource = Extract<BoostSource, "map_drawer" | "area_drawer">;

function createBoostObject(merchant: Place, source: DrawerBoostSource): Boost {
	const boostedUntil = isBoosted(merchant) ? merchant.boosted_until || "" : "";
	return {
		id: merchant.id,
		name: merchant.name || "",
		boost: boostedUntil,
		source,
	};
}

export async function fetchMerchantDetails(
	id: number,
	currentMerchantId: number | null,
	setMerchant: (merchant: Place | null) => void,
	setFetching: (fetching: boolean) => void,
	setLastFetched: (id: number) => void,
	opts?: { signal?: AbortSignal; fresh?: boolean },
): Promise<void> {
	setLastFetched(id);
	setFetching(true);
	setMerchant(null);

	try {
		const merchant = await getPlaceDetails(id, opts);
		if (currentMerchantId === id) {
			setMerchant(merchant);
		}
	} catch (error) {
		// Don't show error if request was cancelled (expected behavior)
		if (axios.isCancel(error)) {
			return;
		}
		console.error("Error fetching merchant details:", error);
		errToast(get(_)("errors.merchantDetailsLoadError"));
	} finally {
		setFetching(false);
	}
}

export async function handleBoost(
	merchant: Place | null,
	merchantId: number | null,
	setBoostLoading: (loading: boolean) => void,
	source: DrawerBoostSource,
): Promise<void> {
	if (!merchant) return;

	trackEvent("boost_click", { source });
	setBoostLoading(true);
	boost.set(createBoostObject(merchant, source));

	try {
		updateMerchantHash(merchantId, "boost");
		setBoostLoading(false);
	} catch (error) {
		console.error("Error fetching exchange rate for boost:", error);
		errToast(get(_)("errors.boostLoadError"));
		boost.set(undefined);
		setBoostLoading(false);
	}
}

export async function handleBoostComplete(
	merchantId: number | null,
	refreshAll: () => Promise<void>,
	resetBoostStore?: Writable<number>,
): Promise<void> {
	try {
		await refreshAll();
	} catch (error) {
		console.error("Error refreshing data after boost:", error);
		// Continue with cleanup even if the refresh fails
	}

	clearBoostState();

	if (resetBoostStore) {
		const currentValue = get(resetBoostStore) as number;
		resetBoostStore.set(currentValue + 1);
	}

	if (merchantId) {
		updateMerchantHash(merchantId, "details");
	}
}

// A drawer opened straight on its boost view (a ?view=boost link, a reload)
// had no click, so none is counted; the flow still learns its source
export async function ensureBoostData(
	merchant: Place | null,
	currentBoost: Boost,
	source: DrawerBoostSource,
): Promise<void> {
	if (!merchant) return;

	if (currentBoost === undefined) {
		boost.set(createBoostObject(merchant, source));
	}
}
