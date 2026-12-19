<script lang="ts">
import axios from "axios";
import { onDestroy, untrack } from "svelte";

import type {
	CommentSource,
	NavigateSource,
	OpeningHoursSource,
	PlacePhotoSource,
	VerifyPromptSource,
} from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { API_BASE } from "#lib/api-base.js";
import {
	CATEGORY_COLOR_CLASSES,
	getIconColorWithFallback,
} from "#lib/categoryMapping.js";
import { displayCommentCount, planCommentsSync } from "#lib/drawerComments.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import type { Place } from "#lib/types.js";
import { formatVerifiedHuman, shareMerchant } from "#lib/utils.js";
import { markVerifyAskShown, shouldAskVerify } from "#lib/verifyAsk.js";
import type { VerifyAnswer } from "#lib/verifyLocation.js";
import { verifyLocationHref } from "#lib/verifyLocation.js";
import { websiteLink } from "#lib/websiteLink.js";
import BoostCard from "$components/BoostCard.svelte";
import CompanionAppPill from "$components/CompanionAppPill.svelte";
import CopyButton from "$components/CopyButton.svelte";
import CommentAddButton from "$components/comments/CommentAddButton.svelte";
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
	// Analytics source for the photo strip: this content renders in the /map
	// drawer and in the area-page drawer
	photoSource?: Extract<PlacePhotoSource, "map_drawer" | "area_drawer">;
	// ?issues worklist (#921): surface the place's derived issues as a
	// collapsed row. Off by default — only the map drawers opt in, and only
	// while the worklist mode is active.
	showIssues?: boolean;
	// Analytics source for the comment funnel. Its own prop, not photoSource:
	// the two funnels only share values by coincidence.
	commentSource?: Extract<CommentSource, "map_drawer" | "area_drawer">;
	// Analytics source for the verify-location funnel and the drawer's
	// "still accepts bitcoin?" ask, same split
	verifySource?: VerifyPromptSource;
	// Analytics source for the Navigate link, same split
	navigateSource?: Extract<NavigateSource, "map_drawer" | "area_drawer">;
	// Analytics source for the week of opening hours, same split
	hoursSource?: Extract<OpeningHoursSource, "map_drawer" | "area_drawer">;
};
let {
	merchant,
	isUpToDate,
	isBoosted,
	boostLoading,
	onBoostClick,
	isLoading = false,
	detailsFailed = false,
	photoSource = "map_drawer",
	showIssues = false,
	commentSource = "map_drawer",
	verifySource = "map_drawer",
	navigateSource = "map_drawer",
	hoursSource = "map_drawer",
}: Props = $props();

// #1620: a place not verified in a year asks "still accepts bitcoin?" in
// place of the small verify link
const showVerifyAsk = $derived(
	shouldAskVerify(merchant, { loading: isLoading, failed: detailsFailed }),
);

// Counted once per place per visit, however often this content remounts
$effect(() => {
	if (!showVerifyAsk) return;
	const id = merchant.id;
	untrack(() => {
		if (markVerifyAskShown(id)) {
			trackEvent("verify_prompt_shown", { source: verifySource });
		}
	});
});

// An answer is a click on the verify link too, so the #1619 funnel keeps
// counting every way into /verify-location
const answerVerify = (answer: VerifyAnswer) => {
	trackEvent("verify_prompt_answer", { answer, source: verifySource });
	trackEvent("verify_location_click", { source: verifySource });
};

const displayName = $derived(
	merchant.localized_name?.[getDisplayLang($locale)] || merchant.name,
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

{#snippet verifyAnswerLink(answer: VerifyAnswer, label: string)}
	<a
		href={verifyLocationHref(String(merchant.id), answer)}
		onclick={() => answerVerify(answer)}
		class="flex-1 rounded-full border border-link px-4 py-1.5 text-center text-sm font-semibold text-link transition-colors hover:bg-link hover:text-white dark:border-white/40 dark:text-white dark:hover:bg-white/10"
	>
		{label}
	</a>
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
		<!-- Category icon -->
		<div
			class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl {CATEGORY_COLOR_CLASSES[
				getIconColorWithFallback(merchant.icon)
			] || 'bg-primary/10 text-primary dark:bg-white/10 dark:text-white'}"
		>
			<Icon w="26" h="26" icon={merchant.icon || 'currency_bitcoin'} type="material" />
		</div>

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
					source={hoursSource}
				/>
			</div>
		</div>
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
			source={navigateSource}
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
		<PlacePhotos placeId={merchant.id} placeName={displayName || ""} layout="drawer" canAdd={!merchant.deleted_at} source={photoSource} />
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
						class="shrink-0 text-primary dark:text-white"
						icon={isUpToDate ? 'verified' : 'error_outline'}
						type="material"
					/>
					<span class="text-sm text-body dark:text-white">
						{formatVerifiedHuman(merchant.verified_at, $locale)}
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

				{#if !isLoading && !showVerifyAsk}
					<span class="text-body dark:text-white/50">·</span>
					<a
						href={verifyLocationHref(String(merchant.id))}
						onclick={() => trackEvent('verify_location_click', { source: verifySource })}
						class="text-xs text-link transition-colors hover:text-hover"
						title={$_('verification.helpImprove')}
					>
						{$_('verification.verifyLocation')}
					</a>
				{/if}
			</div>

			{#if showVerifyAsk}
				<div class="mt-2 rounded-2xl border border-dashed border-gray-300 px-3.5 py-3 dark:border-white/20">
					<p class="text-[15px] leading-5 font-semibold text-primary dark:text-white">{$_('verification.askTitle')}</p>
					<p class="text-[13px] leading-[18px] text-body dark:text-white/70">{$_('verification.askQuestion')}</p>
					<div class="mt-3 flex gap-2">
						{@render verifyAnswerLink('yes', $_('verification.askYes'))}
						{@render verifyAnswerLink('no', $_('verification.askNo'))}
					</div>
				</div>
			{/if}
		</div>

		{#if showIssues}
			<MerchantIssuesRow {merchant} {osmEditUrl} {isLoading} />
		{/if}
	</div>

	<BoostCard
		boosted={isBoosted}
		boostedUntil={merchant.boosted_until}
		loading={boostLoading}
		onClick={onBoostClick}
	/>

	<!-- Comments Section: always shown with its entry point, except on a deleted
	     place without comments -->
	{#if !merchant.deleted_at || comments.length > 0 || commentsLoading || commentsError}
		<div class="border-t border-gray-200 pt-4 dark:border-white/10">
			<div class="mb-2 flex items-center justify-between gap-3">
				<span class="block text-xs text-mapLabel dark:text-white/70">{$_('merchant.comments')}</span>
				{#if !merchant.deleted_at}
					<CommentAddButton
						elementId={String(merchant.id)}
						source={commentSource}
						variant="text"
						onSuccess={handleCommentAdded}
					/>
				{/if}
			</div>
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
							text={comment.text}
							time={comment.created_at}
							authorId={comment.user_id}
							compact={true}
						/>
					{/each}
				</div>
			{:else}
				<p class="text-sm text-body dark:text-white/70">{$_('comments.none')}</p>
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
