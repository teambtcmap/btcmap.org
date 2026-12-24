import type { AppLinkSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";

export type Platform = "android" | "ios" | "web" | "linux" | "windows" | "mac";

export type StoreKey =
	| "app-store"
	| "apk"
	| "apk-beta"
	| "appimage-beta"
	| "exe"
	| "f-droid"
	| "google-play"
	| "linux-package"
	| "obtainium"
	| "web"
	| "zapstore";

export type AppTag = "btcmap" | "powered-by-btcmap" | "coming-soon";

export type AppStoreEntry = {
	store: StoreKey;
	platform: Platform;
	url: string;
};

// A line the download modal shows above an app's store links
export type AppDownloadNote = "notOnGooglePlay";

type AppConfigBase = {
	id: string;
	name: string;
	// path in /static, e.g. '/images/apps/btcmap.png'
	logo: string;
	tag: AppTag;
	// In the order the download modal lists them
	stores: AppStoreEntry[];
	downloadNote?: AppDownloadNote;
};

export type AppConfig =
	| (AppConfigBase & { sponsor: true; sponsorOrder: number })
	| (AppConfigBase & { sponsor: false; sponsorOrder?: never });

export const appConfigs: AppConfig[] = [
	{
		id: "btcmap-web",
		name: "BTC Map",
		logo: "/images/logo.svg",
		tag: "btcmap",
		sponsor: false,
		stores: [
			{
				store: "web",
				platform: "web",
				url: "/map",
			},
		],
	},
	{
		id: "btcmap-android",
		name: "BTC Map",
		logo: "/images/logo.svg",
		tag: "btcmap",
		sponsor: false,
		// Not on Google Play since May 2025 (#251). The APK comes first: it
		// installs without another store, and most visitors have neither
		// F-Droid nor Zapstore (#1718).
		downloadNote: "notOnGooglePlay",
		stores: [
			{
				store: "apk",
				platform: "android",
				url: "https://cdn.static.btcmap.org/builds/btcmap.apk",
			},
			{
				store: "f-droid",
				platform: "android",
				url: "https://f-droid.org/en/packages/org.btcmap/",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/org.btcmap",
			},
			{
				store: "apk-beta",
				platform: "android",
				url: "https://cdn.static.btcmap.org/builds/btcmap-beta.apk",
			},
		],
	},
	{
		id: "btcmap-linux",
		name: "BTC Map",
		logo: "/images/logo.svg",
		tag: "btcmap",
		sponsor: false,
		stores: [
			{
				store: "appimage-beta",
				platform: "linux",
				url: "https://cdn.static.btcmap.org/builds/btcmap-beta.AppImage",
			},
		],
	},
	{
		id: "btcmap-windows",
		name: "BTC Map",
		logo: "/images/logo.svg",
		tag: "btcmap",
		sponsor: false,
		stores: [
			{
				store: "exe",
				platform: "windows",
				url: "https://cdn.static.btcmap.org/builds/btcmap.exe",
			},
		],
	},
	{
		id: "btcmap-ios",
		name: "BTC Map",
		logo: "/images/logo.svg",
		tag: "btcmap",
		sponsor: false,
		stores: [
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/btc-map/id6443604345",
			},
		],
	},

	{
		id: "bitlocal",
		name: "BitLocal",
		logo: "/images/apps/bitlocal.webp",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/bitlocal-btc-friendly-shops/id6447485666",
			},
		],
	},
	{
		id: "bitkit",
		name: "Bitkit",
		logo: "/images/apps/bitkit.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/bitkit-bitcoin-wallet/id6502440655",
			},
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=to.bitkit",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/to.bitkit",
			},
		],
	},
	{
		id: "blitz-wallet",
		name: "Blitz Wallet",
		logo: "/images/apps/blitz-wallet.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.blitzwallet",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.blitzwallet",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/blitz-wallet/id6476810582",
			},
		],
	},
	{
		id: "wos",
		name: "Wallet of Satoshi",
		logo: "/images/apps/wos.png",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 2,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.livingroomofsatoshi.wallet",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/wallet-of-satoshi/id1438599608",
			},
		],
	},
	{
		id: "alby",
		name: "Alby Go",
		logo: "/images/apps/alby.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.getalby.mobile",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.getalby.mobile",
			},
			{
				store: "apk",
				platform: "android",
				url: "https://github.com/getAlby/go/releases/latest",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/alby-go/id6471335774",
			},
		],
	},
	{
		id: "aqua",
		name: "Aqua",
		logo: "/images/apps/aqua.png",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 4,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=io.aquawallet.android",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/io.aquawallet.android",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/aqua-wallet/id6468594241",
			},
		],
	},
	{
		id: "cash-app",
		name: "Cash App",
		logo: "/images/apps/cash-app.webp",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 1,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.squareup.cash",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/cash-app/id711923939",
			},
		],
	},
	{
		id: "coinos",
		name: "Coinos",
		logo: "/images/apps/coinos.webp",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 3,
		stores: [
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/io.coinos",
			},
			{
				store: "apk",
				platform: "android",
				url: "https://github.com/coinos/coinos-ui/releases/latest",
			},
			{
				store: "web",
				platform: "web",
				url: "https://coinos.io",
			},
		],
	},
	{
		id: "fedi",
		name: "Fedi",
		logo: "/images/apps/fedi.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.fedi",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.fedi",
			},
			{
				store: "apk",
				platform: "android",
				url: "https://apk.fedi.xyz",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/fedi-alpha/id6448916281",
			},
		],
	},
	{
		id: "manna",
		name: "Manna",
		logo: "/images/apps/manna.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.lightning.manna",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/in/app/manna-bitcoin-wallet/id6745337602",
			},
		],
	},
	{
		id: "stacked",
		name: "Stacked Wallet",
		logo: "/images/apps/stacked.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=nz.lightningpay.wallet",
			},
		],
	},
	{
		id: "speed",
		name: "Speed Wallet",
		logo: "/images/apps/speed.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.app.speedwallet",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/speed-wallet-buy-bitcoin/id6462426281",
			},
		],
	},
	{
		id: "sovran",
		name: "Sovran",
		logo: "/images/apps/sovran.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/in/app/sovran/id6499554529",
			},
		],
	},
	{
		id: "blink",
		name: "Blink",
		logo: "/images/apps/blink.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=io.blink.wallet",
			},
			{
				store: "apk",
				platform: "android",
				url: "https://github.com/blinkbitcoin/blink-mobile/releases/latest",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.galoyapp",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/blink-bitcoin-wallet/id1559600189",
			},
		],
	},
	{
		id: "bull-bitcoin",
		name: "Bull Bitcoin Wallet",
		logo: "/images/apps/bull-bitcoin.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.bullbitcoin.mobile",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.bullbitcoin.mobile",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/ca/app/bull-bitcoin-wallet/id6474683604",
			},
		],
	},
	{
		id: "club-orange",
		name: "Club Orange",
		logo: "/images/apps/club-orange.png",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 5,
		stores: [
			{
				store: "google-play",
				platform: "android",
				url: "https://play.google.com/store/apps/details?id=com.orangepill",
			},
			{
				store: "apk",
				platform: "android",
				url: "https://github.com/ClubOrangeBitcoin/ClubOrange-releases/releases/latest/download/ClubOrange.apk",
			},
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/com.orangepill",
			},
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/us/app/orangepill-app-bitcoin/id1627034193",
			},
			{
				store: "web",
				platform: "web",
				url: "https://www.cluborange.org",
			},
		],
	},
	{
		id: "skate-spots",
		name: "Skate Spots",
		logo: "/images/apps/skate-spots.png",
		tag: "powered-by-btcmap",
		sponsor: true,
		sponsorOrder: 6,
		stores: [
			{
				store: "zapstore",
				platform: "android",
				url: "https://zapstore.dev/apps/org.skatespots.app",
			},
			{
				store: "web",
				platform: "web",
				url: "https://skate-spots.org",
			},
		],
	},
	{
		id: "trustless",
		name: "Trustless",
		logo: "/images/apps/trustless.png",
		tag: "powered-by-btcmap",
		sponsor: false,
		stores: [
			{
				store: "app-store",
				platform: "ios",
				url: "https://apps.apple.com/it/app/id6756965117",
			},
		],
	},
];

// The visitor left for one of an app's stores, an APK or its web app (#1678)
export const trackAppStoreClick = (
	app: AppConfig,
	store: StoreKey,
	source: AppLinkSource,
) => trackEvent("app_store_click", { app: app.id, store, source });

// A single-destination app leaves for its store straight from the button; the
// others open the download modal. A beta build is the exception among the
// single-destination apps: the modal names it before the download starts.
export const opensDownloadModal = (app: AppConfig) =>
	app.stores.length !== 1 ||
	app.stores[0].store === "apk-beta" ||
	app.stores[0].store === "appimage-beta";

// An app's button was pressed. A single-store app leaves for its store
// straight away, so that's its store click too; the others open the
// download modal, whose links report theirs.
export const trackAppClick = (app: AppConfig, source: AppLinkSource) => {
	trackEvent("app_click", { app: app.id, source });
	if (!opensDownloadModal(app)) {
		trackAppStoreClick(app, app.stores[0].store, source);
	}
};
