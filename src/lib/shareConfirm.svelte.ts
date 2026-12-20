import type { MerchantShareSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { shareMerchant } from "#lib/utils.js";

const CONFIRM_MS = 2000;

// A place's Share button (#1793): copies the page link, reports where it was
// pressed, and confirms for two seconds (the icon turns into a tick). Call it
// while the component is set up: the pending reset is cleared with it.
export const createShareConfirm = (source: () => MerchantShareSource) => {
	let confirmed = $state(false);
	let timeout: ReturnType<typeof setTimeout> | undefined;

	$effect(() => () => clearTimeout(timeout));

	return {
		get confirmed() {
			return confirmed;
		},
		share(placeId: number | string) {
			trackEvent("merchant_share_click", { source: source() });
			shareMerchant(placeId);
			clearTimeout(timeout);
			confirmed = true;
			timeout = setTimeout(() => (confirmed = false), CONFIRM_MS);
		},
	};
};
