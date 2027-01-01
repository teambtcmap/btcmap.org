import type { MerchantShareSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { shareMerchant } from "#lib/utils.js";

const CONFIRM_MS = 2000;

// A place's Share button (#1793): copies the page link, reports where it was
// pressed, and confirms for two seconds (the icon turns into a tick) once
// the clipboard took it. Call it while the component is set up: the pending
// reset is cleared with it, and a copy that lands after it confirms nothing.
export const createShareConfirm = (source: () => MerchantShareSource) => {
	let confirmed = $state(false);
	let timeout: ReturnType<typeof setTimeout> | undefined;

	let live = true;

	$effect(() => () => {
		live = false;
		clearTimeout(timeout);
	});

	return {
		get confirmed() {
			return confirmed;
		},
		async share(placeId: number | string) {
			trackEvent("merchant_share_click", { source: source() });
			try {
				await shareMerchant(placeId);
			} catch (error) {
				// No permission, or no clipboard (an insecure origin)
				console.warn("share: the link wasn't copied", error);
				return;
			}
			if (!live) return;
			clearTimeout(timeout);
			confirmed = true;
			timeout = setTimeout(() => (confirmed = false), CONFIRM_MS);
		},
	};
};
