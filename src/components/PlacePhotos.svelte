<script lang="ts">
import type { Snippet } from "svelte";
import { tick } from "svelte";

import type { PlacePhotoAddEntry, PlacePhotoSource } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import type { CurrentUser } from "#lib/currentUser.js";
import { fetchCurrentUser } from "#lib/currentUser.js";
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import {
	canReorderPhotos,
	MAX_PHOTOS_PER_PICK,
	prepareUpload,
	splitPick,
	undoUploads,
	uploadPlacePhoto,
	uploadPlacePhotos,
} from "#lib/placePhotos.js";
import { createPlacePhotos } from "#lib/placePhotosState.svelte.js";
import { session } from "#lib/session.js";
import { errToast, successToast, warningToast } from "#lib/utils.js";
import HydratingAuthPrompt from "$components/auth/HydratingAuthPrompt.svelte";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import PlacePhotoLead from "$components/PlacePhotoLead.svelte";
import PlacePhotoReorder from "$components/PlacePhotoReorder.svelte";
import PlacePhotoViewer from "$components/PlacePhotoViewer.svelte";
import Skeleton from "$components/Skeleton.svelte";

import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

// Community photos for a place (#1469): a "Photos N · Add photo" header over
// the photos, a full-screen viewer, and a one-row invitation when there are
// no photos yet. PlacePhotoLead draws the photos (#1779): on the page and in
// the drawer the first photo leads, large.
type Props = {
	placeId: number;
	// Shown in the viewer's caption, so a shared photo says where it is
	placeName: string;
	// drawer: the lead's swipe at every width, never the page's lg+ grid
	layout?: PlaceLayout;
	// Deleted places keep their photos but take no new ones
	canAdd?: boolean;
	// Where the photo/add analytics events came from
	source: PlacePhotoSource;
	// The page's photos, loaded with its HTML so the lead photo is in it
	// (docs/key-routes.md); null or unset: loaded here in the browser
	initialPhotos?: PlaceImage[] | null;
	// The page: drawn on the phone's lead photo (Save)
	photoAction?: Snippet;
	// Out: whether the photos (or their skeleton) carry photoAction, so the
	// page can leave Save out of its header only then. Unset until the
	// component runs in the browser.
	carriesAction?: boolean;
};

let {
	placeId,
	placeName,
	layout = "page",
	canAdd = true,
	source,
	initialPhotos,
	photoAction,
	carriesAction = $bindable(),
}: Props = $props();

// The viewer's filmstrip
const tileHeight = $derived(layout === "drawer" ? 88 : 112);

const gallery = createPlacePhotos({
	placeId: () => placeId,
	initialPhotos: () => initialPhotos,
	source: () => source,
});
const photos = $derived(gallery.photos);
const uploading = $derived(gallery.uploading);

let fileInput = $state<HTMLInputElement>();
let lead = $state<PlacePhotoLead>();
let showAuthPrompt = $state(false);
// Roles decide whether to offer Reorder (admin/root); null while signed out
let currentUser = $state<CurrentUser | null>(null);
$effect(() => {
	if (!$session) {
		currentUser = null;
		return;
	}
	let stale = false;
	fetchCurrentUser().then((user) => {
		if (!stale) currentUser = user;
	});
	return () => {
		stale = true;
	};
});
const showReorder = $derived(
	canAdd && uploading === 0 && canReorderPhotos(photos, currentUser),
);
let addButton = $state<HTMLButtonElement>();
let highlightAdd = $state(false);
// Briefly marks whichever add control is on screen after sign-in
const HIGHLIGHT_ADD_CLASS = "animate-pulse bg-link/10 ring-2 ring-link";

// The lead, or the skeleton that holds its place, is on screen: a failed
// load, or the last photo deleted, gives Save back to the header
$effect(() => {
	carriesAction = layout === "page" && !!photoAction && gallery.showing;
});

// The lead knows which of its tiles are on screen
const focusTile = (index: number) => {
	lead?.focusPhoto(index);
};

// Focus the tile of the photo that was on screen: works for deep-link
// opens too, and on macOS Safari, where a click doesn't focus the link.
// Opened from All photos: back to that button, like any dialog's opener.
const closeViewer = async (index: number) => {
	const via = gallery.close();
	if (via === null) return;
	await tick();
	if (via === "all" && lead?.focusAllPhotos()) return;
	focusTile(index);
};

// A photo deleted from the viewer: focus the tile that took its place (or
// the new last one)
const handlePhotoDeleted = async (imageId: number, index: number) => {
	if (!gallery.deleted(imageId)) return;
	await tick();
	// No photos left: the empty-state add button takes the focus
	const left = gallery.photos?.length ?? 0;
	if (left) focusTile(Math.min(index, left - 1));
	else addButton?.focus();
};

// Signed-out users sign in right here instead of leaving for /login, so
// they stay on the place they wanted to photograph.
const handleAddClick = (entry: PlacePhotoAddEntry) => {
	trackEvent("place_photo_add_click", {
		source,
		entry,
		signedIn: !!$session,
	});
	if ($session) fileInput?.click();
	else showAuthPrompt = true;
};

// Browsers may refuse the picker here since the click's user activation
// can expire during login. Undetectable, so also bring the Add button into
// view, focus it and highlight it briefly: then it's one obvious tap away.
const handleAuthenticated = async () => {
	await tick();
	// At lg+ the page grid's Add photo is the one on screen
	if (!lead?.focusAdd()) {
		addButton?.scrollIntoView({ block: "nearest", inline: "nearest" });
		addButton?.focus({ preventScroll: true });
	}
	highlightAdd = true;
	setTimeout(() => {
		highlightAdd = false;
	}, 4000);
	fileInput?.click();
};

// "Undo" on the upload toast: an accidental upload is one tap from gone
const undoUpload = async (
	id: number,
	stored: PlaceImage[],
	client: AuthedClient,
) => {
	trackEvent("place_photo_upload_undo_click", { source, count: stored.length });
	gallery.undoing(id);
	const { removed, complete } = await undoUploads(
		id,
		stored.map((p) => p.id),
		client,
	);
	gallery.undone(id, removed);
	if (complete) {
		trackEvent("place_photo_upload_undo_success", {
			source,
			count: removed.length,
		});
		successToast(
			$_("placePhotos.undone", { values: { count: removed.length } }),
		);
	} else {
		errToast($_("placePhotos.deleteFailed"));
	}
};

// The lead brings the spot where new photos land back into view
const showUploadSpot = () => lead?.showUploadSpot();

const handleReorderClick = () => {
	trackEvent("place_photo_reorder_click", { source });
	gallery.reorderOpen = true;
};

const handleFiles = async (event: Event) => {
	const input = event.currentTarget as HTMLInputElement;
	const { batch, dropped } = splitPick(Array.from(input.files ?? []));
	input.value = "";
	if (dropped) {
		warningToast(
			$_("placePhotos.tooMany", { values: { max: MAX_PHOTOS_PER_PICK } }),
		);
	}
	if (!batch.length || !$session) return;
	// Uploads and their undo go out as the account that picked the files
	const client = authedClient();

	const id = gallery.startUpload(batch.length);
	showUploadSpot();
	const { stored, failed } = await uploadPlacePhotos(
		batch,
		async (file) => uploadPlacePhoto(id, await prepareUpload(file), client),
		gallery.uploadSettled,
	);

	if (stored.length) {
		if (gallery.uploaded(id, stored)) showUploadSpot();
		successToast(
			$_("placePhotos.uploaded", { values: { count: stored.length } }),
			{
				label: $_("placePhotos.undo"),
				onClick: () => undoUpload(id, stored, client),
			},
		);
		trackEvent("place_photo_add_success", { source, count: stored.length });
	}
	if (failed.length) {
		// One event per pick, like the success: the first failure's status
		trackFailure(
			"place_photo_add_failure",
			{ source, count: failed.length },
			failed[0],
		);
		console.error("place photos: upload failed", failed.map(errorStatus));
		errToast(
			$_("placePhotos.uploadFailed", { values: { count: failed.length } }),
		);
	}
};
</script>

{#if gallery.loadFailed}
	<!-- Nothing: see loadFailed -->
{:else if photos === undefined && layout === 'page'}
	<!-- Only when the server couldn't list the photos: the empty row's size -->
	<LoadingStatus />
	<Skeleton class="block h-16 rounded-2xl" />
{:else if photos === undefined}
	<LoadingStatus />
	<Skeleton class="block aspect-video w-full rounded-xl" />
{:else if photos.length || uploading}
	<!-- The page's lead photo comes first: below lg the header moves under it
	     (the page puts the photos at the top). The page's photos carry Add
	     photo (and, on the phone, Save) themselves, and at lg+ the count (All
	     photos), so the header stays only to offer Reorder -->
	<!-- The page wraps the photos in its own "Photos" region, so a second
	     region here would only repeat it; the drawer has none -->
	<svelte:element
		this={layout === 'page' ? 'div' : 'section'}
		aria-labelledby={layout === 'page' ? undefined : `place-photos-${placeId}-${layout}`}
		class={layout === 'page' ? 'flex flex-col' : undefined}
	>
		<div
			class="mb-2 flex items-center justify-between gap-3 {layout === 'page' && photos.length ? `max-lg:order-last max-lg:mt-2 max-lg:mb-0 ${showReorder ? '' : 'hidden'}` : ''}"
		>
			<span
				id="place-photos-{placeId}-{layout}"
				class="flex items-baseline gap-1.5 text-xs text-mapLabel dark:text-white/70"
			>
				{$_('placePhotos.title')}
				<span class="tabular-nums">{photos.length}</span>
			</span>
			{#if canAdd}
				<div class="flex items-center gap-3">
					{#if showReorder}
						<button
							type="button"
							onclick={handleReorderClick}
							class="-my-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-link transition-colors hover:bg-link/10"
						>
							<Icon w="20" h="20" icon="swap_vert" type="material" />
							{$_('placePhotos.reorder')}
						</button>
					{/if}
					<button
						bind:this={addButton}
						type="button"
						onclick={() => handleAddClick('header')}
						class="-mx-2 -my-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-link transition-colors hover:bg-link/10 {highlightAdd ? HIGHLIGHT_ADD_CLASS : ''} {layout === 'page' && photos.length ? 'hidden' : ''}"
					>
						<Icon w="20" h="20" icon="add_a_photo" type="material" />
						{$_('placePhotos.add')}
					</button>
				</div>
			{/if}
		</div>

		<PlacePhotoLead
			bind:this={lead}
			{placeId}
			{layout}
			{photos}
			{uploading}
			uploadSpot={gallery.uploadSpot}
			{canAdd}
			highlightClass={highlightAdd ? HIGHLIGHT_ADD_CLASS : ''}
			{source}
			onOpen={gallery.open}
			onAdd={handleAddClick}
			{photoAction}
		/>
	</svelte:element>
{:else if canAdd}
	<button
		bind:this={addButton}
		type="button"
		onclick={() => handleAddClick('empty')}
		class="flex w-full items-center gap-3 rounded-2xl border border-dashed border-gray-300 px-3.5 py-3 text-left transition-colors hover:border-link hover:bg-link/5 dark:border-white/20 {highlightAdd ? HIGHLIGHT_ADD_CLASS : ''}"
	>
		<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-brand dark:bg-white/10">
			<Icon w="20" h="20" icon="add_a_photo" type="material" />
		</span>
		<span class="min-w-0">
			<span class="block text-[15px] leading-5 font-semibold text-link">{$_('placePhotos.emptyTitle')}</span>
			<span class="block text-[13px] leading-[18px] text-body dark:text-white/70">{$_('placePhotos.emptyHint')}</span>
		</span>
		<!-- The page's row reads as a call to action: the action drawn as a
		     button inside it (the whole row is the button) -->
		{#if layout === 'page'}
			<span
				class="ml-auto flex w-fit shrink-0 items-center gap-1.5 rounded-xl bg-action px-4 py-2 text-sm font-semibold whitespace-nowrap text-white max-sm:hidden"
			>
				<Icon w="18" h="18" icon="add" type="material" class="shrink-0" />
				{$_('placePhotos.add')}
			</span>
		{/if}
	</button>
{/if}

{#if canAdd}
	<!-- An explicit list, not image/*: iOS then hands over HEIC photos
	     converted to JPEG, while image/* can pass HEIC through, which
	     createImageBitmap can't decode in Chrome/Firefox. Mobile
	     browsers still offer the camera with this list. -->
	<input
		bind:this={fileInput}
		type="file"
		accept="image/jpeg,image/png,image/webp"
		multiple
		class="hidden"
		onchange={handleFiles}
	/>
{/if}

{#if photos && photos.length >= 2}
	<PlacePhotoReorder
		bind:open={gallery.reorderOpen}
		{placeId}
		{photos}
		{source}
		onSaved={gallery.reorderSaved}
		onConflict={gallery.reorderConflict}
	/>
{/if}

{#if photos?.length && gallery.viewerIndex !== null}
	<PlacePhotoViewer
		{placeId}
		{placeName}
		{photos}
		startIndex={gallery.viewerIndex}
		thumbHeight={tileHeight}
		{source}
		onIndexChange={gallery.shown}
		onClose={closeViewer}
		onDeleted={handlePhotoDeleted}
	/>
{/if}

{#if canAdd}
	<HydratingAuthPrompt
		bind:open={showAuthPrompt}
		titleId="photo-auth-prompt-title"
		title={$_("placePhotos.promptTitle")}
		description={$_("placePhotos.promptDescription")}
		onCreateAccountClick={() =>
			trackEvent("place_photo_prompt_create_account_click")}
		onLoginClick={() => trackEvent("place_photo_prompt_login_click")}
		onAuthenticated={handleAuthenticated}
	/>
{/if}
