<script lang="ts">
import axios from "axios";
import { onDestroy, untrack } from "svelte";

import type { DrawerSurface, MissingField } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { API_BASE } from "#lib/api-base.js";
import { displayCommentCount, planCommentsSync } from "#lib/drawerComments.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import { shouldAskMissingField } from "#lib/missingField.js";
import { nameInLanguage } from "#lib/placeName.js";
import type { Place } from "#lib/types.js";
import {
	formatVerifiedAge,
	formatVerifiedHuman,
	shareMerchant,
} from "#lib/utils.js";
import { shouldAskVerify } from "#lib/verifyAsk.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import { websiteLink } from "#lib/websiteLink.js";
import AddFieldLink from "$components/AddFieldLink.svelte";
import BoostCard from "$components/BoostCard.svelte";
import CategoryIconTile from "$components/CategoryIconTile.svelte";
import CompanionAppPill from "$components/CompanionAppPill.svelte";
import CopyButton from "$components/CopyButton.svelte";
import CommentEntry from "$components/comments/CommentEntry.svelte";
import HostLabel from "$components/HostLabel.svelte";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import MerchantComment from "$components/MerchantComment.svelte";
import MerchantIssuesRow from "$components/MerchantIssuesRow.svelte";
import NavigateLink from "$components/NavigateLink.svelte";
import OpeningHoursWeek from "$components/OpeningHoursWeek.svelte";
import OpenStatusPill from "$components/OpenStatusPill.svelte";
import PaymentMethodPills from "$components/PaymentMethodPills.svelte";
import PlacePhotos from "$components/PlacePhotos.svelte";
import SaveButton from "$components/SaveButton.svelte";
import Skeleton from "$components/Skeleton.svelte";
import VerifyAsk from "$components/VerifyAsk.svelte";

import { resolve } from "$app/paths";
import type { PlaceComment } from "$types/btcmap-api/PlaceComment";

type Props = {
	merchant: Place;
	isUpToDate: boolean;
	isBoosted: boolean;
	boostLoading: boolean;
	onBoostClick: () => void;
	isLoading?: boolean;
	// The details request failed and `merchant` is still the bulk-feed row,
	// which lacks verified_at (the map drawers keep it on error)
	detailsFailed?: boolean;
	// The drawer this renders in: the /map drawer or the area-page drawer.
	// Every analytics event fired from here reports it as its source.
	surface?: DrawerSurface;
	// ?issues worklist (#921): surface the place's derived issues as a
	// collapsed row. Off by default — only the map drawers opt in, and only
	// while the worklist mode is active.
	showIssues?: boolean;
};
let {
	merchant,
	isUpToDate,
	isBoosted,
	boostLoading,
	onBoostClick,
	isLoading = false,
	detailsFailed = false,
	surface = "map_drawer",
	showIssues = false,
}: Props = $props();

// #1620: a place not verified in a year asks "still accepts bitcoin?" in
// place of the small verify link
const showVerifyAsk = $derived(
	shouldAskVerify(merchant, { loading: isLoading, failed: detailsFailed }),
);

const displayName = $derived(
	nameInLanguage(
		merchant.name,
		merchant.localized_name,
		getDisplayLang($locale),
	),
);

const companionAppUrl = $derived(
	merchant["osm:payment:lightning:companion_app_url"] ||
		merchant.required_app_url,
);

const phone = $derived(merchant.phone || merchant["osm:contact:phone"]);
const website = $derived(
	websiteLink(merchant.website || merchant["osm:contact:website"]),
);

const osmEditUrl = $derived(
	merchant.osm_edit_url ||
		merchant.osm_url ||
		`https://www.openstreetmap.org/node/${merchant.id}`,
);

// Missing hours or phone read "Add …" once the details are in (#1793).
// Only with the API's own editor link: the fallbacks above can be the OSM
// viewer, or a node URL built from BTC Map's id, which is no OSM node.
const addFieldUrl = $derived(
	shouldAskMissingField(merchant, merchant.osm_edit_url, {
		loading: isLoading,
		failed: detailsFailed,
	})
		? merchant.osm_edit_url
		: undefined,
);

onDestroy(() => {
	clearTimeout(shareTimeout);
});

let shareConfirm = $state(false);
let shareTimeout: ReturnType<typeof setTimeout>;

// Comments state
let comments = $state<PlaceComment[]>([]);
let commentsLoading = $state(false);
let commentsError = $state(false);
// Plain variables: the fetch guard reads them, but writing them must not
// re-run the effect below.
let lastFetchedId: number | null = null;
// The place a comment was just posted for from this drawer. Its record still
// says 0 comments (see drawerComments.ts), so the effect below must not wipe
// the list that was just fetched.
let addedForId: number | null = null;
// The place `comments` was fetched for: lifts the chip count past a stale record
let commentsLoadedFor = $state<number | null>(null);
let abortController: AbortController | null = null;

// Non-retrying axios instance for fast fail
const fastApi = axios.create({ timeout: 5000 });

// Fetch comments when merchant changes (with proper guards). `.pre` keeps the
// legacy `$:` timing: it runs before the first render, so the loading
// skeleton shows from the first paint.
$effect.pre(() => {
	const id = merchant?.id;
	if (addedForId !== null && addedForId !== id) addedForId = null;
	const plan = planCommentsSync({
		id,
		count: merchant?.comments,
		lastFetchedId,
		addedForId,
	});
	if (plan === "fetch" && id !== undefined) {
		untrack(() => fetchComments(id));
	} else if (plan === "clear") {
		// Skip fetch if no comments exist. A request still in flight for the
		// previous place must not repopulate the list.
		abortController?.abort();
		abortController = null;
		comments = [];
		commentsLoading = false;
		commentsError = false;
		lastFetchedId = null;
		commentsLoadedFor = null;
	}
});

// A comment was published from this drawer: show it without a reload
function handleCommentAdded() {
	addedForId = merchant.id;
	fetchComments(merchant.id);
}

async function fetchComments(placeId: number) {
	// Cancel any pending request
	if (abortController) {
		abortController.abort();
	}
	const controller = new AbortController();
	abortController = controller;

	commentsLoading = true;
	commentsError = false;
	lastFetchedId = placeId;
	commentsLoadedFor = null;

	try {
		const response = await fastApi.get(
			`${API_BASE}/v4/places/${placeId}/comments`,
			{ signal: controller.signal },
		);
		// Validate response is an array
		if (Array.isArray(response.data)) {
			comments = response.data;
			commentsLoadedFor = placeId;
		} else {
			comments = [];
			commentsError = true;
		}
	} catch (err) {
		if (axios.isCancel(err)) return;
		console.error("Error fetching comments:", err);
		commentsError = true;
	} finally {
		// Only the latest request owns the loading state: a cancelled one must
		// not clear it (or the controller) of the request that replaced it
		if (abortController === controller) {
			commentsLoading = false;
			abortController = null;
		}
	}
}
</script>

{#snippet addFieldRow(field: MissingField, icon: string, editUrl: string)}
	<div class="flex items-center gap-2">
		<Icon w="16" h="16" class="shrink-0 text-body dark:text-white/70" {icon} type="material" />
		<AddFieldLink {field} {editUrl} source={surface} class="text-sm" />
	</div>
{/snippet}

<div class="space-y-4">
	{#if isLoading}
		<LoadingStatus />
	{/if}

	{#if merchant.deleted_at}
		<div class="rounded-lg bg-red-600 p-3 text-center text-sm text-white">
			<p class="font-semibold">
				<Icon w="16" h="16" class="mr-1 inline-block text-white" icon="skull" type="material" />
				{$_('merchant.deletedBanner')}
			</p>
		</div>
	{/if}

	<div class="flex items-start gap-3">
		<CategoryIconTile icon={merchant.icon} size="lg" />

		<div class="min-w-0 flex-1">
			{#if displayName}
				<a
					href={resolve(`merchant/${merchant.id}`)}
					onclick={() => trackEvent('merchant_name_click')}
					class="inline-block text-[22px] leading-snug font-semibold text-link transition-colors hover:text-hover"
					title={$_('merchant.merchantName')}
				>
					{displayName}
				</a>
			{:else if isLoading}
				<Skeleton class="h-7 w-3/4 rounded-lg" />
			{/if}

			{#if merchant.address}
				<p
					class="mt-0.5 flex items-start gap-1 text-sm text-body dark:text-white"
					title={$_('merchant.address')}
				>
					<span class="min-w-0">{merchant.address}</span>
					<CopyButton
						value={merchant.address}
						size="14"
						label={$_('merchant.copyAddress')}
						copiedLabel={$_('merchant.addressCopied')}
						class="-mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-body/60 transition-colors hover:bg-gray-100 hover:text-link dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
					/>
				</p>
			{:else if isLoading}
				<Skeleton class="mt-1 h-5 w-1/2 rounded" />
			{/if}

			{#if merchant.opening_hours}
				<div class="mt-1">
					<OpenStatusPill hours={merchant.opening_hours} lat={merchant.lat} long={merchant.lon} />
				</div>
			{/if}
		</div>
	</div>

	{#if merchant.opening_hours}
		<div class="flex items-start gap-2" title={$_('merchant.openingHours')}>
			<Icon
				w="16"
				h="16"
				class="mt-0.5 shrink-0 text-body dark:text-white/70"
				icon="schedule"
				type="material"
			/>
			<div class="min-w-0 text-sm text-body dark:text-white">
				<OpeningHoursWeek
					hours={merchant.opening_hours}
					lat={merchant.lat}
					lon={merchant.lon}
					source={surface}
				/>
			</div>
		</div>
	{:else if addFieldUrl}
		{@render addFieldRow('hours', 'schedule', addFieldUrl)}
	{/if}

	{#if phone}
		<div class="flex items-center gap-2">
			<Icon
				w="16"
				h="16"
				class="shrink-0 text-body dark:text-white/70"
				icon="phone"
				type="material"
			/>
			<a href="tel:{phone}" class="text-sm text-link transition-colors hover:text-hover">
				{phone}
			</a>
		</div>
	{:else if addFieldUrl}
		{@render addFieldRow('phone', 'phone', addFieldUrl)}
	{/if}

	{#if website}
		<div class="flex items-center gap-2">
			<Icon
				w="16"
				h="16"
				class="shrink-0 text-body dark:text-white/70"
				icon="language"
				type="material"
			/>
			<a
				href={website.href}
				target="_blank"
				rel="noopener noreferrer"
				class="min-w-0 text-sm text-link transition-colors hover:text-hover"
			>
				<HostLabel host={website.host} />
			</a>
		</div>
	{/if}

	<div class="flex justify-around border-t border-b border-gray-200 py-3 dark:border-white/10">
		<SaveButton id={merchant.id} type="place" variant="icon-stack" />

		<NavigateLink
			place={{ lat: merchant.lat, lon: merchant.lon, name: displayName }}
			source={surface}
			class="flex flex-col items-center gap-1 text-primary dark:text-white"
		>
			<span
				class="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-white dark:bg-primary"
			>
				<Icon w="18" h="18" icon="explore" type="material" />
			</span>
			<span class="text-[11px]">{$_('merchant.navigate')}</span>
		</NavigateLink>

		<a
			href={osmEditUrl}
			target="_blank"
			rel="noopener noreferrer"
			class="flex flex-col items-center gap-1 text-primary dark:text-white"
		>
			<span
				class="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 transition-colors hover:bg-gray-50 dark:border-white/20 dark:hover:bg-white/10"
			>
				<Icon w="18" h="18" icon="edit" type="material" />
			</span>
			<span class="text-[11px]">{$_('merchant.edit')}</span>
		</a>

		<button
			onclick={() => {
				trackEvent("merchant_share_click", { source: surface });
				shareMerchant(merchant.id);
				clearTimeout(shareTimeout);
				shareConfirm = true;
				shareTimeout = setTimeout(() => (shareConfirm = false), 2000);
			}}
			class="flex flex-col items-center gap-1 text-primary dark:text-white"
		>
			<span
				class="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 transition-colors hover:bg-gray-50 dark:border-white/20 dark:hover:bg-white/10"
			>
				<Icon w="18" h="18" icon={shareConfirm ? 'check_circle' : 'share'} type="material" />
			</span>
			<span class="text-[11px]">{$_('merchant.share')}</span>
		</button>

		<a
			href={resolve(`merchant/${merchant.id}#comments`)}
			class="flex flex-col items-center gap-1 text-primary dark:text-white"
		>
			<span
				class="flex h-9 w-9 items-center justify-center rounded-full border border-gray-300 transition-colors hover:bg-gray-50 dark:border-white/20 dark:hover:bg-white/10"
			>
				<span class="text-sm font-bold">{displayCommentCount(merchant.comments, comments.length, commentsLoadedFor === merchant.id)}</span>
			</span>
			<span class="text-[11px]">{$_('merchant.comments')}</span>
		</a>
	</div>

	<div class="pt-3">
		<PlacePhotos placeId={merchant.id} placeName={displayName || ""} layout="drawer" canAdd={!merchant.deleted_at} source={surface} />
	</div>

	<div class="divide-y divide-gray-200 dark:divide-white/10">
		{#if merchant['osm:payment:lightning'] === 'yes' || merchant['osm:payment:onchain'] === 'yes' || merchant['osm:payment:lightning_contactless'] === 'yes' || companionAppUrl}
			<div class="flex items-center gap-2 py-2.5">
				<PaymentMethodPills
					onchain={merchant['osm:payment:onchain']}
					lightning={merchant['osm:payment:lightning']}
					contactless={merchant['osm:payment:lightning_contactless']}
				/>
				{#if companionAppUrl}
					<CompanionAppPill url={companionAppUrl} />
				{/if}
			</div>
		{:else if isLoading}
			<div class="flex gap-2 py-2.5">
				<Skeleton class="h-7 w-20 rounded-full" />
				<Skeleton class="h-7 w-20 rounded-full" />
			</div>
		{/if}

		<div class="py-2.5">
			<div class="flex items-center gap-2">
				{#if merchant.verified_at}
					<Icon
						w="16"
						h="16"
						class="shrink-0 {isUpToDate ? 'text-primary dark:text-white' : 'text-amber-700 dark:text-amber-400'}"
						icon={isUpToDate ? 'verified' : 'error_outline'}
						type="material"
					/>
					<span class="text-sm text-body dark:text-white">
						<!-- A stale date reads as its age: "22 months ago" -->
						{$_('verification.verifiedWhen', {
							values: {
								date: isUpToDate
									? formatVerifiedHuman(merchant.verified_at, $locale, {
										inSentence: true,
									})
									: formatVerifiedAge(merchant.verified_at, $locale),
							},
						})}
					</span>
				{:else if isLoading}
					<Skeleton class="h-5 w-32 rounded" />
				{:else}
					<Icon
						w="16"
						h="16"
						class="shrink-0 text-body dark:text-white/70"
						icon="error_outline"
						type="material"
					/>
					<span class="text-sm text-body dark:text-white" title={$_('verification.outdatedTooltip')}
						>---</span
					>
				{/if}

				{#if !isLoading && !showVerifyAsk && !merchant.deleted_at}
					<span class="text-body dark:text-white/50">·</span>
					<a
						href={verifyLocationHref(String(merchant.id))}
						onclick={() => trackEvent('verify_location_click', { source: surface })}
						class="text-xs text-link transition-colors hover:text-hover"
						title={$_('verification.helpImprove')}
					>
						{$_('verification.verifyLocation')}
					</a>
				{/if}
			</div>

			{#if showVerifyAsk}
				<div class="mt-2">
					<VerifyAsk placeId={merchant.id} source={surface} layout="drawer" />
				</div>
			{/if}
		</div>

		{#if showIssues && !merchant.deleted_at}
			<MerchantIssuesRow {merchant} {osmEditUrl} {isLoading} />
		{/if}
	</div>

	<!-- A deleted place can't be verified or boosted -->
	{#if !merchant.deleted_at}
		<BoostCard
			boosted={isBoosted}
			boostedUntil={merchant.boosted_until}
			loading={boostLoading}
			onClick={onBoostClick}
		/>
	{/if}

	<!-- Comments Section: always shown with its entry point, except on a deleted
	     place without comments. The label, the empty state, the box and the
	     list sit 12 px apart, so the box neither runs into the hint above it
	     nor reads as the first card of the list below it -->
	{#if !merchant.deleted_at || comments.length > 0 || commentsLoading || commentsError}
		<div class="flex flex-col gap-3 border-t border-gray-200 pt-4 dark:border-white/10">
			<span class="block text-xs text-mapLabel dark:text-white/70">{$_('merchant.comments')}</span>
			<CommentEntry
				layout="drawer"
				empty={!commentsLoading && !commentsError && comments.length === 0}
				deleted={!!merchant.deleted_at}
				elementId={String(merchant.id)}
				source={surface}
				onSuccess={handleCommentAdded}
			/>
			{#if commentsLoading}
				<div class="space-y-2">
					<LoadingStatus />
					<Skeleton class="h-12 w-full rounded" />
					<Skeleton class="h-12 w-full rounded" />
				</div>
			{:else if commentsError}
				<div class="rounded-lg bg-red-100 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300">
					{$_('errors.loadFailed')}
				</div>
			{:else if comments.length > 0}
				<div class="space-y-2">
					{#each [...comments].reverse() as comment (comment.id)}
						<MerchantComment
							layout="drawer"
							text={comment.text}
							time={comment.created_at}
							authorId={comment.user_id}
						/>
					{/each}
				</div>
			{/if}
		</div>
	{/if}

	<div class="pt-2 text-center">
		<a
			href={resolve(`merchant/${merchant.id}`)}
			onclick={() => trackEvent('merchant_profile_click')}
			class="inline-flex items-center gap-1 text-sm text-link transition-colors hover:text-hover"
		>
			{$_('merchant.seeFullProfile')}
			<Icon w="14" h="14" icon="arrow_forward" type="material" />
		</a>
	</div>
</div>
