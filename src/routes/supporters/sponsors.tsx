import type en from "#lib/i18n/locales/en.json";

export type SponsorshipLevel =
	| "Explorer"
	| "Wayfinder"
	| "Cartographer"
	| "Navigator"
	| "Pioneer"
	| "Pleb";

export const individualLevels: SponsorshipLevel[] = ["Pleb"];

// Individual supporters are fetched server-side from the Geyser leaderboard.
// See +page.server.ts.

export type Sponsor = {
	name: string;
	url: string;
	icon?: string;
	iconDark?: string;
	level: SponsorshipLevel;
};

export type Pleb = {
	id: string;
	name: string;
	url?: string;
	avatar?: string;
	sats?: number;
};

type TierTexts = (typeof en)["supporters"]["tiers"];

// A level with its own text keys. A tier with a cta in en.json has to have
// its ctaKey, the pleb tier has none: plebs give through Geyser instead.
export type SponsorshipTier = {
	[L in SponsorshipLevel]: {
		level: L;
		headlineKey: `supporters.tiers.${Lowercase<L>}.headline`;
	} & (TierTexts[Lowercase<L>] extends { cta: string }
		? { ctaKey: `supporters.tiers.${Lowercase<L>}.cta` }
		: { ctaKey?: never });
}[SponsorshipLevel];

export const sponsorshipTiers: SponsorshipTier[] = [
	{
		level: "Explorer",
		headlineKey: "supporters.tiers.explorer.headline",
		ctaKey: "supporters.tiers.explorer.cta",
	},
	{
		level: "Wayfinder",
		headlineKey: "supporters.tiers.wayfinder.headline",
		ctaKey: "supporters.tiers.wayfinder.cta",
	},
	{
		level: "Cartographer",
		headlineKey: "supporters.tiers.cartographer.headline",
		ctaKey: "supporters.tiers.cartographer.cta",
	},
	{
		level: "Navigator",
		headlineKey: "supporters.tiers.navigator.headline",
		ctaKey: "supporters.tiers.navigator.cta",
	},
	{
		level: "Pioneer",
		headlineKey: "supporters.tiers.pioneer.headline",
		ctaKey: "supporters.tiers.pioneer.cta",
	},
	{ level: "Pleb", headlineKey: "supporters.tiers.pleb.headline" },
];

export const sponsors: Sponsor[] = [
	{
		name: "Club Orange",
		url: "https://www.cluborange.org",
		icon: "/images/supporters/club-orange.png",
		level: "Explorer",
	},
	{
		name: "JAN3",
		url: "https://jan3.com",
		icon: "/images/supporters/jan3.svg",
		iconDark: "/images/supporters/jan3-dark.svg",
		level: "Explorer",
	},
	{
		name: "Sats n Facts",
		url: "https://geyser.fund/project/satsnfacts",
		icon: "/images/supporters/satsnfacts.png",
		level: "Explorer",
	},
	{
		name: "Bittylicious",
		url: "https://bittylicious.com/",
		icon: "/images/supporters/bittylicious.png",
		level: "Explorer",
	},
	{
		name: "BTC Curacao",
		url: "https://btccuracao.com/",
		icon: "/images/supporters/btccuracao.png",
		level: "Cartographer",
	},
	{
		name: "OpenSats",
		url: "https://opensats.org/",
		icon: "/images/supporters/opensats.png",
		level: "Wayfinder",
	},
	{
		name: "Wallet of Satoshi",
		url: "https://www.walletofsatoshi.com/",
		icon: "/images/supporters/wos.png",
		level: "Navigator",
	},
	{
		name: "Coinos",
		url: "https://coinos.io/",
		icon: "/images/supporters/coinos.svg",
		iconDark: "/images/supporters/coinos-dark.svg",
		level: "Wayfinder",
	},
	{
		name: "Spiral",
		url: "https://spiral.xyz/",
		icon: "/images/supporters/spiral.svg",
		level: "Pioneer",
	},
	{
		name: "Square",
		url: "https://squareup.com/",
		icon: "/images/supporters/square.svg",
		iconDark: "/images/supporters/square-dark.svg",
		level: "Pioneer",
	},
];
