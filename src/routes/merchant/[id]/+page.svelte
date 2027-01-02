<script lang="ts">
export let data: MerchantPageData;

import { onMount } from "svelte";
import { toStore } from "svelte/store";

import { startBoost } from "#lib/boost.js";
import { commentAnchorFromHash, commentDomId } from "#lib/commentPermalink.js";
import { summarizeEdits } from "#lib/editSummary.js";
import { _, getDisplayLang, locale } from "#lib/i18n/index.js";
import {
	merchantCanonicalUrl,
	merchantMetaDescription,
} from "#lib/merchantMeta.js";
import { missingFieldAsks } from "#lib/missingField.js";
import { getOpenStatus } from "#lib/openingHoursStatus.js";
import { newestFirst } from "#lib/placeComments.svelte.js";
import { DETAILS_LOADED } from "#lib/placeDetailsState.js";
import { jsonLdScript, placeJsonLd } from "#lib/placeJsonLd.js";
import { placeCategoryKey, placeFeatures } from "#lib/placeKind.js";
import { nameInLanguage } from "#lib/placeName.js";
import { placesById, resetBoost } from "#lib/store.js";
import type { MerchantActivityEvent, MerchantPageData } from "#lib/types.js";
import { isBoosted } from "#lib/utils.js";
import { shouldAskVerify } from "#lib/verifyAsk.js";
import AddFieldLink from "$components/AddFieldLink.svelte";
import Boost from "$components/Boost.svelte";
import BoostCard from "$components/BoostCard.svelte";
import CompanionAppPill from "$components/CompanionAppPill.svelte";
import CommentEntry from "$components/comments/CommentEntry.svelte";
import Icon from "$components/Icon.svelte";
import MerchantComment from "$components/MerchantComment.svelte";
import OpenStatusPill from "$components/OpenStatusPill.svelte";
import PaymentMethodPills from "$components/PaymentMethodPills.svelte";
import PlaceEditSummary from "$components/PlaceEditSummary.svelte";
import PlacePhotos from "$components/PlacePhotos.svelte";
import PlaceVerifyRow from "$components/PlaceVerifyRow.svelte";
import SaveButton from "$components/SaveButton.svelte";
import ShowTags from "$components/ShowTags.svelte";
import TaggingIssues from "$components/TaggingIssues.svelte";
import VerifyAsk from "$components/VerifyAsk.svelte";

import MerchantActionChips from "./components/MerchantActionChips.svelte";
import MerchantDetailsPanel from "./components/MerchantDetailsPanel.svelte";
import MerchantEvent from "./components/MerchantEvent.svelte";
import MerchantHeader from "./components/MerchantHeader.svelte";
import MerchantMapCard from "./components/MerchantMapCard.svelte";
import MerchantNearby from "./components/MerchantNearby.svelte";
import MerchantTabs from "./components/MerchantTabs.svelte";
import TaggerTools from "./components/TaggerTools.svelte";
import { browser } from "$app/env";
import { refreshAll } from "$app/navigation";
import { page } from "$app/state";

// Server data is consumed directly; only the fields the page itself renders
// (hero, payment indicator, action chips, activity) are mirrored here.
let icon: string | undefined;
let address: string | undefined;
let description: string | undefined;
let phone: string | undefined;
let hours: string | undefined;
let lat: number;
let long: number;
let merchantEvents: MerchantActivityEvent[] = [];
let name: string | undefined;

$: icon = data.icon;
$: address = data.address;
$: description = data.description;
$: phone = data.phone;
$: hours = data.hours;
$: companionAppUrl =
	data.osmTags?.["payment:lightning:companion_app_url"] ||
	data.placeData.required_app_url;
// Only "yes" payment tags render a pill; gate the box on that (not on
// getPaymentMethod() truthiness, which is also true for payment:*=no).
$: hasPaymentPill =
	data.osmTags?.["payment:onchain"] === "yes" ||
	data.osmTags?.["payment:lightning"] === "yes" ||
	data.osmTags?.["payment:lightning_contactless"] === "yes";
// No hours: the Accepts card says so and links to the editor, like the
// sidebar's hours row (#1793)
$: addHoursUrl = missingFieldAsks(data.placeData, DETAILS_LOADED).hours;
// Hours the parser can't read show no state, so they don't hold the card open
$: hasOpenStatus = !!getOpenStatus(hours, { lat: data.lat, lon: data.lon });
// "Been here recently?" (#1620) under the comment box (#1793)
$: showVerifyAsk = shouldAskVerify(data.placeData, DETAILS_LOADED);
$: lat = data.lat;
$: long = data.lon;
$: merchantEvents = data.activity;
$: editSummary = summarizeEdits(merchantEvents);
$: name = data.name;

// The place's own name in the app language, without the generic fallback
$: placeName = nameInLanguage(
	name,
	data.localizedName,
	getDisplayLang($locale),
);
// $locale is passed so a language switch rebuilds the fallback
$: displayName =
	placeName ||
	$_("merchant.fallbackName", {
		values: { id: data.placeData.id },
		locale: $locale ?? undefined,
	});
$: deletedAt = data.placeData.deleted_at;
// The phone leads with the photos when the server found some; a removed
// place keeps the map on top, under its notice. Decided once per place: a
// refresh of the same page's data (a comment posted) that finds photos
// added or gone would otherwise move the photos to the other slot and
// remount them, dropping an open viewer or a running upload
let photosLeadFor: string | undefined;
let photosLead = false;
$: if (data.id !== photosLeadFor) {
	photosLeadFor = data.id;
	photosLead = (data.photos?.length ?? 0) > 0 && !data.placeData.deleted_at;
}
// The phone's Save rides on the lead photo while there is one to ride on.
// Unknown on the server: the photos the server counted are assumed to load.
let photosCarrySave: boolean | undefined;

// Both /merchant/<id> and /merchant/<osm type>:<osm id> name the numeric URL
$: canonicalUrl = merchantCanonicalUrl(data.placeData.id);
// $locale is passed so a language switch rebuilds the text: $_ keeps the
// same function for every language
$: metaDescription = merchantMetaDescription(
	data.placeData,
	displayName,
	(key, values) => $_(key, { values }),
	$locale,
);
// schema.org data for search engines; none for a removed place
$: jsonLd = placeJsonLd(data.placeData, canonicalUrl, data.countryCode);
// What kind of place it is and what it offers, from its OSM tags (#1778)
$: categoryKey = placeCategoryKey(data.placeData);
$: features = placeFeatures(data.placeData);
$: heroIcon = deletedAt
	? "skull"
	: icon && icon !== "question_mark"
		? icon
		: "currency_bitcoin";

// Make comments reactive to server data updates (from refreshAll() after adding comment)
let comments: typeof data.comments;
$: comments = data.comments;

// Boost reflects both server data and store updates, but only while active.
let boosted: string | undefined;
$: {
	const placeInStore = $placesById.get(Number(data.id));
	const mergedPlace = placeInStore || data.placeData;
	boosted =
		mergedPlace && isBoosted(mergedPlace)
			? mergedPlace.boosted_until
			: undefined;
}

// Open the boost modal via the $boost store (same trigger BoostButton uses);
// $resetBoost clears the loading state when the modal flow finishes.
let boostLoading = false;
const resetBoostLoading = () => {
	boostLoading = false;
};
$: $resetBoost && resetBoostLoading();
const handleBoost = () => {
	boostLoading = true;
	// The store's copy, like `boosted` above: it knows a boost made here
	startBoost(
		$placesById.get(Number(data.id)) || data.placeData,
		"merchant_page",
	);
};

let eventCount = 50;
$: eventsPaginated = merchantEvents.slice(0, eventCount);

// Which comment the current #comment-<id> permalink targets. Read the hash
// from page.url, not window.location: Kit updates page state inside its
// link click handler before the browser applies the fragment navigation,
// so the window value can be one hash behind at that point.
// toStore bridges the runes-based page state into this legacy component's $:
// statement, which only re-runs on store or local-variable changes.
const pageHash = toStore(() => page.url.hash);
$: targetCommentAnchor = commentAnchorFromHash($pageHash);

onMount(async () => {
	// A shared permalink misses the browser's native anchor scroll because
	// the page body renders after the i18n loading gate; land on the comment
	// once it is in the DOM.
	if (targetCommentAnchor) {
		document.getElementById(targetCommentAnchor)?.scrollIntoView();
	}

	if (browser) {
		// Refresh localforage so the main map / saved lists reflect current data.
		try {
			const { updatePlaceInCache } = await import("#lib/sync/places.js");
			await updatePlaceInCache(data.placeData);
		} catch (error) {
			console.error("Could not update place in localforage:", error);
		}
	}
});

const ogImage = `https://api.btcmap.org/og/element/${data.id}`;
</script>

<svelte:head>
	<title>{placeName ? placeName + ' - ' : ''}BTC Map - {$_('meta.merchant')}</title>
	<link rel="canonical" href={canonicalUrl} />
	<meta name="description" content={metaDescription} />
	<meta property="og:description" content={metaDescription} />
	<meta name="twitter:description" content={metaDescription} />
	{#if jsonLd}
		<!-- Every value comes from OSM: jsonLdScript escapes it for the tag -->
		{@html jsonLdScript(jsonLd)}
	{/if}
	<meta property="og:image" content={ogImage} />
	<meta property="og:title" content="{placeName ? placeName + ' - ' : ''}BTC Map - {$_('meta.merchant')}" />
	<meta name="twitter:title" content="{placeName ? placeName + ' - ' : ''}BTC Map - {$_('meta.merchant')}" />
	<meta name="twitter:image" content={ogImage} />
</svelte:head>

<!-- One column on the phone, in DOM order, so focus follows what you see
     (map first, #1790). A place the server found photos for leads with them
     instead, and the map shrinks to a strip with the address below the
     actions (#1779); decided once per load, so an upload or a failed image
     doesn't move the page. At lg+ (#1793) the header and photos run across
     the page, then a wide column for what people do and write and a 344 px
     sidebar for the facts, 64 px apart and at most 1088 px wide in all, so
     the text lines stay short and the columns breathe. The wide column's
     parts are grid items in rows 3 to 5; the sidebar is one item spanning
     rows 3 to 6, whose last row (1fr) takes up its extra height so the wide
     column's rows stay tight.
     Below lg the sidebar dissolves (`contents`) between the actions and the
     tabs. Not sticky: the sidebar is taller than a laptop screen. -->
<div
	class="my-10 flex flex-col gap-4 text-left md:my-16 lg:mx-auto lg:grid lg:max-w-[1088px] lg:grid-cols-[minmax(0,1fr)_344px] lg:grid-rows-[auto_auto_auto_auto_auto_1fr] lg:items-start lg:gap-x-16 lg:gap-y-6"
>
	{#if photosLead}
		<section aria-label={$_('placePhotos.title')} class="lg:col-span-2 lg:row-start-2 lg:mb-2">
			<PlacePhotos placeId={Number(data.id)} placeName={displayName} canAdd={!deletedAt} source="merchant_page" initialPhotos={data.photos} bind:carriesAction={photosCarrySave}>
				{#snippet photoAction()}
					<SaveButton id={Number(data.id)} type="place" variant="photo" class="!mx-0 !w-auto" />
				{/snippet}
			</PlacePhotos>
		</section>
	{/if}

	<div class="lg:col-span-2 lg:row-start-1 lg:mb-2">
		{#if data.placeData.deleted_at}
			<!-- In the content column, rounded like the page's other cards -->
			<div class="mb-6 rounded-2xl bg-red-600 p-4 text-center text-white md:mb-8">
				<p class="text-lg font-semibold">
					<Icon w="20" h="20" class="mr-2 inline-block text-white" icon="skull" type="material" />
					{$_('merchant.deletedNotice')}
				</p>
				<p class="mt-1 text-sm">{$_('merchant.deletedDetail')}</p>
			</div>
		{/if}

		<MerchantHeader
			id={data.id}
			name={displayName}
			category={categoryKey ? $_(categoryKey) : undefined}
			{address}
			{features}
			icon={heroIcon}
			boosted={!!boosted}
			deleted={!!deletedAt}
			saveOnPhoto={photosLead && photosCarrySave !== false}
			onBoost={handleBoost}
			{boostLoading}
		/>
	</div>

	{#if !photosLead}
		<section aria-label={$_('placePhotos.title')} class="lg:col-span-2 lg:row-start-2 lg:mb-2">
			<PlacePhotos placeId={Number(data.id)} placeName={displayName} canAdd={!deletedAt} source="merchant_page" initialPhotos={data.photos} />
		</section>
	{/if}

	<div class="space-y-4 lg:col-start-1 lg:row-start-3">
		<!-- A removed place leads with the places nearby: whoever followed an
		     old link came to pay with bitcoin somewhere -->
		{#if deletedAt}
			<MerchantNearby places={data.nearby} {lat} lon={long} deleted failed={data.nearbyFailed} />
		{/if}

		<!-- What it takes and whether it's open now (#1793): the state at the
		     end of the line, under the pills when they fill it -->
		{#if hasPaymentPill || companionAppUrl || hasOpenStatus || addHoursUrl}
			<div class="rounded-2xl border border-gray-300 p-4 dark:border-white/20 dark:bg-white/5">
				<div class="flex flex-wrap items-center gap-2">
					{#if hasPaymentPill}
						<PaymentMethodPills
							onchain={data.osmTags?.['payment:onchain']}
							lightning={data.osmTags?.['payment:lightning']}
							contactless={data.osmTags?.['payment:lightning_contactless']}
						/>
					{/if}
					{#if companionAppUrl}
						<CompanionAppPill url={companionAppUrl} />
					{/if}
					{#if hours}
						<span class="ml-auto"><OpenStatusPill {hours} {lat} {long} variant="text" /></span>
					{:else if addHoursUrl}
						<span class="ml-auto text-sm text-body dark:text-white/80">
							{$_('merchant.hoursUnknown')} ·
							<AddFieldLink field="hours" editUrl={addHoursUrl} source="merchant_page" class="font-semibold" />
						</span>
					{/if}
				</div>
			</div>
		{/if}

		<MerchantActionChips
			id={data.id}
			place={{ lat, lon: long, name: placeName }}
			{phone}
			osmEditUrl={data.osmEditUrl}
		/>

		{#if description}
			<p class="text-primary dark:text-white">{description}</p>
		{/if}
	</div>

	<!-- sidebar -->
	<div class="flex min-w-0 flex-col gap-6 max-lg:contents lg:col-start-2 lg:row-span-4 lg:row-start-3">
		<!-- Boost in reach without a scroll (#1812 review): first in the
		     sidebar at lg, beside the Accepts card, and right under the actions
		     on the phone. A deleted place can't be boosted. -->
		{#if !deletedAt}
			<div class="lg:order-first">
				<BoostCard
					boosted={!!boosted}
					boostedUntil={boosted}
					loading={boostLoading}
					onClick={handleBoost}
				/>
			</div>
		{/if}

		<!-- The one part the phone shows out of DOM order: without photos the
		     map leads the page. Details lead the sidebar's facts at lg. -->
		<div class="lg:order-first {photosLead ? '' : 'max-lg:order-first'}">
			<MerchantMapCard
				id={data.id}
				{address}
				{lat}
				{long}
				boosted={!!boosted}
				deleted={!!deletedAt}
				strip={photosLead}
			/>
		</div>

		<!-- Last surveyed / verify; a deleted place can't be verified, and
		     nobody keeps it up to date, so it gets no edit summary either
		     (its last "edit" would be the deletion) -->
		<div class="space-y-1.5">
			<PlaceVerifyRow place={data.placeData} details={DETAILS_LOADED} layout="page" source="merchant_page" />
			{#if editSummary && !deletedAt}
				<PlaceEditSummary summary={editSummary} />
			{/if}
		</div>

		<!-- Unboxed: the sidebar's facts are set apart by whitespace and the
		     rules between their rows, not a card around them -->
		<section class="max-lg:mt-2 lg:order-first">
			<h3 class="mb-4 text-lg font-semibold text-primary lg:mb-1 dark:text-white">
				{$_('merchant.details')}
			</h3>
			<MerchantDetailsPanel {data} />
		</section>

		<div>
			<TaggerTools osmTags={data.osmTags} issues={data.issues} osmViewUrl={data.osmViewUrl} />
		</div>
	</div>

	<div class="max-lg:mt-2 lg:col-start-1 lg:row-start-4">
		<MerchantTabs commentsCount={comments.length} activityCount={merchantEvents.length}>
			{#snippet commentsPanel()}
				<CommentEntry
					layout="page"
					empty={!comments.length}
					deleted={!!deletedAt}
					elementId={data.id}
					source="merchant_page"
					onSuccess={refreshAll}
				/>
				{#if showVerifyAsk}
					<div class="mb-4">
						<VerifyAsk placeId={data.placeData.id} source="merchant_page" layout="page" />
					</div>
				{/if}
				{#if comments && comments.length}
					<div class="space-y-4">
						{#each newestFirst(comments) as comment (comment.id)}
							<MerchantComment
								layout="page"
								commentId={comment.id}
								text={comment.text}
								time={comment['created_at']}
								authorId={comment.user_id}
								highlighted={targetCommentAnchor === commentDomId(comment.id)}
							/>
						{/each}
					</div>
				{/if}
			{/snippet}

			{#snippet activityPanel()}
				{#if merchantEvents && merchantEvents.length}
					<div class="divide-y divide-gray-200 dark:divide-white/10">
						{#each eventsPaginated as event (event.id)}
							<MerchantEvent
								action={event.type}
								user_id={event.user_id}
								user_name={event.user_name}
								user_tip={event.user_tip}
								time={event['created_at']}
							/>
						{/each}
					</div>

					{#if eventsPaginated.length !== merchantEvents.length}
						<button
							class="mx-auto mt-4 block text-xl font-semibold text-link transition-colors hover:text-hover"
							on:click={() => (eventCount = eventCount + 50)}>{$_('info.loadMore')}</button
						>
					{/if}
				{:else}
					<p class="text-body dark:text-white">{$_('info.noActivity')}</p>
				{/if}
			{/snippet}
		</MerchantTabs>
	</div>

	<!-- Nearby places right under the comments (#1782) -->
	{#if data.nearby.length && !deletedAt}
		<div class="pt-2 lg:col-start-1 lg:row-start-5 lg:pt-0">
			<MerchantNearby places={data.nearby} {lat} lon={long} />
		</div>
	{/if}
</div>

{#if browser}
	<Boost />
{/if}

<ShowTags />
<TaggingIssues />
