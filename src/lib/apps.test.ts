import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("#lib/analytics.js", () => ({ trackEvent: vi.fn() }));

import { trackEvent } from "#lib/analytics.js";
import type { AppConfig } from "#lib/apps.js";
import { appConfigs, trackAppClick, trackAppStoreClick } from "#lib/apps.js";

const app = (stores: AppConfig["stores"]): AppConfig => ({
	id: "wallet",
	name: "Wallet",
	logo: "/images/apps/wallet.png",
	tag: "powered-by-btcmap",
	sponsor: false,
	stores,
});

const playStore = {
	store: "google-play",
	platform: "android",
	url: "https://play.google.com/store/apps/details?id=wallet",
} as const;
const appStore = {
	store: "app-store",
	platform: "ios",
	url: "https://apps.apple.com/app/id1",
} as const;

describe("trackAppClick", () => {
	beforeEach(() => {
		vi.mocked(trackEvent).mockReset();
	});

	// #1678: a single-store app leaves for its store straight from the button
	it("counts a single-store app's press as the store click too", () => {
		trackAppClick(app([playStore]), "apps");

		expect(vi.mocked(trackEvent).mock.calls).toEqual([
			["app_click", { app: "wallet", source: "apps" }],
			[
				"app_store_click",
				{ app: "wallet", store: "google-play", source: "apps" },
			],
		]);
	});

	// The download modal's links report the store click for the others
	it("counts only the press for an app with several stores", () => {
		trackAppClick(app([playStore, appStore]), "home");

		expect(trackEvent).toHaveBeenCalledExactlyOnceWith("app_click", {
			app: "wallet",
			source: "home",
		});
	});

	// The modal names a beta build before the download starts
	it("leaves a single beta build to the download modal", () => {
		trackAppClick(
			app([
				{
					store: "appimage-beta",
					platform: "linux",
					url: "https://cdn.static.btcmap.org/builds/btcmap-beta.AppImage",
				},
			]),
			"apps",
		);

		expect(trackEvent).toHaveBeenCalledExactlyOnceWith("app_click", {
			app: "wallet",
			source: "apps",
		});
	});
});

describe("trackAppStoreClick", () => {
	it("reports the app, the store and the page", () => {
		vi.mocked(trackEvent).mockReset();

		trackAppStoreClick(app([playStore, appStore]), "app-store", "home");

		expect(trackEvent).toHaveBeenCalledExactlyOnceWith("app_store_click", {
			app: "wallet",
			store: "app-store",
			source: "home",
		});
	});
});

// #1718: half the Android visitors closed the download modal without a pick
describe("BTC Map for Android", () => {
	const android = appConfigs.find((a) => a.id === "btcmap-android");

	it("offers the APK first, which installs without another store, and the beta last", () => {
		const stores = android?.stores.map((s) => s.store);

		expect(android).toBeDefined();
		expect(stores?.[0]).toBe("apk");
		expect(stores?.at(-1)).toBe("apk-beta");
	});

	it("says in the modal that it isn't on Google Play", () => {
		expect(android?.downloadNote).toBe("notOnGooglePlay");
	});
});

describe("BTC Map for Windows", () => {
	const windows = appConfigs.find((a) => a.id === "btcmap-windows");

	it("downloads the exe from the CDN", () => {
		expect(windows?.stores).toEqual([
			{
				store: "exe",
				platform: "windows",
				url: "https://cdn.static.btcmap.org/builds/btcmap.exe",
			},
		]);
	});
});
