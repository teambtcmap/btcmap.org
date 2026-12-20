<script lang="ts">
import type { MissingField } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import { shouldAskMissingField } from "#lib/missingField.js";
import { DETAILS_LOADED } from "#lib/placeDetailsState.js";
import type { MerchantPageData } from "#lib/types.js";
import { areaIconSrc } from "#lib/utils.js";
import { websiteLink } from "#lib/websiteLink.js";
import AddFieldLink from "$components/AddFieldLink.svelte";
import HostLabel from "$components/HostLabel.svelte";
import Icon from "$components/Icon.svelte";
import OpeningHoursWeek from "$components/OpeningHoursWeek.svelte";

import MerchantCountryLink from "./MerchantCountryLink.svelte";
import { resolve } from "$app/paths";

type Props = {
	data: MerchantPageData;
};

let { data }: Props = $props();

// payment:uri comes from a free-form OSM tag, so it can contain anything
// — including a javascript: / data: / vbscript: URL that would execute
// on click. Only render it when the scheme is on a small allowlist of
// payment-shaped URIs.
const SAFE_PAYMENT_SCHEMES = new Set([
	"http:",
	"https:",
	"lightning:",
	"bitcoin:",
	"mailto:",
]);

const safePaymentHref = (raw: string | undefined): string | undefined => {
	if (!raw) return undefined;
	try {
		const parsed = new URL(raw);
		return SAFE_PAYMENT_SCHEMES.has(parsed.protocol.toLowerCase())
			? raw
			: undefined;
	} catch {
		return undefined;
	}
};

const payHref = $derived(
	data.payment?.type === "uri"
		? safePaymentHref(data.payment.url)
		: data.payment?.type === "pouch" && data.payment.username
			? `https://app.pouch.ph/${encodeURIComponent(data.payment.username)}`
			: data.payment?.type === "coinos" && data.payment.username
				? `https://coinos.io/${encodeURIComponent(data.payment.username)}`
				: undefined,
);

// The link names the site, like the map drawer: a generic "Website" says
// nothing about where the link goes
const website = $derived(websiteLink(data.website));

// The website sits under Contact with the phone (#1793); Links are the rest
const hasLinks = $derived(
	!!(data.instagram || data.facebook || data.twitter || data.email || payHref),
);

// Missing hours or phone read "Add …" (#1793). The page has its details
// from the server, so there is no loading state to wait for.
const addUrl = $derived(
	shouldAskMissingField(data.placeData, data.osmEditUrl, DETAILS_LOADED)
		? data.osmEditUrl
		: undefined,
);

const labelClass =
	"text-xs font-semibold uppercase tracking-wide text-body dark:text-white/60";
// Links read as links: an icon and the name, in the link colour
const linkClass =
	"inline-flex items-center gap-1.5 text-sm font-semibold text-link transition-colors hover:text-hover";

const withProtocol = (value: string, base: string): string =>
	value.startsWith("http") ? value : `${base}${value}`;
</script>

{#snippet addFieldRow(field: MissingField, label: string, editUrl: string)}
	<div class="flex items-start justify-between gap-4 py-3">
		<dt class={labelClass}>{label}</dt>
		<dd class="text-right text-sm">
			<AddFieldLink {field} {editUrl} source="merchant_page" />
		</dd>
	</div>
{/snippet}

<div class="space-y-6 text-left">
	<!-- contact + hours. In the lg+ sidebar each label sits above its value;
	     the selectors reach every row so new rows follow without their own
	     classes. divide-y draws each row's bottom border, so the row before a
	     hidden last address row drops its own. -->
	<dl
		class="divide-y divide-gray-300 dark:divide-white/10 lg:[&>div]:flex-col lg:[&>div]:gap-1 lg:[&_dd]:text-left lg:[&_dd_details]:text-left lg:[&_dd_ul]:ml-0 lg:[&>div:has(+.address-row:last-child)]:border-b-0"
	>
		<!-- Phone and website, each with its icon. Without a phone the row
		     asks for one (#1793), above a website if there is one. -->
		{#if data.phone || addUrl || website}
			<div class="flex items-start justify-between gap-4 py-3">
				<dt class={labelClass}>{$_('info.contact')}</dt>
				<dd class="flex min-w-0 flex-col items-end gap-1 text-right text-sm lg:items-start">
					{#if data.phone}
						<a href={`tel:${data.phone}`} class="inline-flex items-center gap-2 text-link hover:text-hover">
							<Icon w="16" h="16" icon="phone" type="material" class="shrink-0 text-body dark:text-white/60" />
							{data.phone}
						</a>
					{:else if addUrl}
						<span class="inline-flex items-center gap-2">
							<Icon w="16" h="16" icon="phone" type="material" class="shrink-0 text-body dark:text-white/60" />
							<AddFieldLink field="phone" editUrl={addUrl} source="merchant_page" />
						</span>
					{/if}
					{#if website}
						<a
							href={website.href}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex max-w-full min-w-0 items-center gap-2 text-link hover:text-hover"
						>
							<Icon w="16" h="16" icon="language" type="material" class="shrink-0 text-body dark:text-white/60" />
							<HostLabel host={website.host} />
						</a>
					{/if}
				</dd>
			</div>
		{/if}

		<!-- At lg+ the map card above shows the address with Copy -->
		{#if data.address}
			<div class="address-row flex items-start justify-between gap-4 py-3 lg:hidden">
				<dt class={labelClass}>{$_('merchant.address')}</dt>
				<dd class="text-right text-sm text-primary dark:text-white">{data.address}</dd>
			</div>
		{/if}

		{#if data.hours}
			<div class="flex items-start justify-between gap-4 py-3">
				<dt class={labelClass}>{$_('info.hours')}</dt>
				<dd class="text-sm text-primary dark:text-white">
					<OpeningHoursWeek
						hours={data.hours}
						lat={data.lat}
						lon={data.lon}
						source="merchant_page"
						align="end"
						openAtLg
					/>
				</dd>
			</div>
		{:else if addUrl}
			{@render addFieldRow('hours', $_('info.hours'), addUrl)}
		{/if}
	</dl>

	<!-- links / socials / pay -->
	{#if hasLinks}
		<div class="space-y-3">
			<h4 class={labelClass}>{$_('merchant.links')}</h4>
			<div class="flex flex-wrap gap-x-4 gap-y-2">
				{#if data.instagram}
					<a href={withProtocol(data.instagram, 'https://instagram.com/')} target="_blank" rel="noopener noreferrer" class={linkClass}>
						<Icon w="16" h="16" icon="instagram" type="fa" />
						{$_('merchant.socialInstagram')}
					</a>
				{/if}
				{#if data.facebook}
					<a href={withProtocol(data.facebook, 'https://facebook.com/')} target="_blank" rel="noopener noreferrer" class={linkClass}>
						<Icon w="16" h="16" icon="facebook" type="fa" />
						{$_('merchant.socialFacebook')}
					</a>
				{/if}
				{#if data.twitter}
					<a href={withProtocol(data.twitter, 'https://twitter.com/')} target="_blank" rel="noopener noreferrer" class={linkClass}>
						<Icon w="16" h="16" icon="x-twitter" type="fa" />
						{$_('merchant.socialX')}
					</a>
				{/if}
				{#if data.email}
					<a href={`mailto:${data.email}`} class={linkClass}>
						<Icon w="16" h="16" icon="email" type="material" />
						{$_('merchant.email')}
					</a>
				{/if}
				{#if payHref}
					<a href={payHref} target="_blank" rel="noopener noreferrer" class={linkClass}>
						<Icon w="16" h="16" icon="bolt" type="material" />
						{$_('merchant.pay')}
					</a>
				{/if}
			</div>
		</div>
	{/if}

	<!-- country: the way up from the place to the rest of its country -->
	{#if data.country}
		<div class="space-y-3">
			<h4 class={labelClass}>{$_('meta.country')}</h4>
			<MerchantCountryLink country={data.country} />
		</div>
	{/if}

	<!-- communities -->
	{#if data.areas && data.areas.length}
		<div class="space-y-3">
			<h4 class={labelClass}>{$_('nav.communities')}</h4>
			<div class="flex flex-col gap-2">
				{#each data.areas as community (community.id)}
					<a
						href={resolve(`community/${encodeURIComponent(community.id)}`)}
						class="flex items-center gap-3 rounded-xl border border-gray-300 px-2.5 py-2 text-sm font-semibold text-primary transition-colors hover:border-link hover:text-link dark:border-white/20 dark:text-white dark:hover:border-link dark:hover:text-link"
					>
						<img
							src={areaIconSrc(community.id, community.tags['icon:square'])}
							alt=""
							loading="lazy"
							class="h-7 w-7 shrink-0 rounded-full object-cover"
							onerror={(event) => {
								const target = event.target;
								if (target instanceof HTMLImageElement) {
									target.src = '/images/bitcoin.svg';
								}
							}}
						/>
						<span class="min-w-0 break-words">{community.tags.name}</span>
					</a>
				{/each}
			</div>
		</div>
	{/if}
</div>
