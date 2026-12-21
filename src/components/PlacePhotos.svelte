<script lang="ts">
import type { Snippet } from "svelte";
import { tick, untrack } from "svelte";

import type {
	PlacePhotoAddEntry,
	PlacePhotoOpenVia,
	PlacePhotoSource,
} from "#lib/analytics.js";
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
	deepLinkTarget,
	fetchPlacePhotos,
	firstUnarrangedIndex,
	MAX_PHOTOS_PER_PICK,
	prepareUpload,
	prependUploaded,
	splitPick,
	undoUploads,
	uploadPlacePhoto,
	uploadPlacePhotos,
	withPhotoParam,
} from "#lib/placePhotos.js";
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

// undefined = loading, [] = none
let photos = $state<PlaceImage[] | undefined>(
	untrack(() => initialPhotos ?? undefined),
);
let uploading = $state(0);
let viewerIndex = $state<number | null>(null);
let fileInput = $state<HTMLInputElement>();
let lead = $state<PlacePhotoLead>();
let showAuthPrompt = $state(false);
let reorderOpen = $state(false);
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
// Uploads land where the API will list them: after the photos an admin
// arranged, before the rest
const uploadSpot = $derived(firstUnarrangedIndex(photos));
let addButton = $state<HTMLButtonElement>();
let highlightAdd = $state(false);
// Briefly marks whichever add control is on screen after sign-in
const HIGHLIGHT_ADD_CLASS = "animate-pulse bg-link/10 ring-2 ring-link";

// The map drawer reuses this component across merchants, so refetch on
// every placeId change and drop answers for a place we already left.
// Through a $derived: a legacy parent's prop getter (placeId={merchant.id})
// makes every refresh of its merchant object a dependency, and re-running
// on the same id would close an open viewer (e.g. a ?photo= deep link).
// A failed load hides the photos: "Be the first to add a photo" would be a
// false claim about a place whose photos just didn't arrive
let loadFailed = $state(false);
// The lead, or the skeleton that holds its place, is on screen: a failed
// load, or the last photo deleted, gives Save back to the header
$effect(() => {
	carriesAction =
		layout === "page" &&
		!!photoAction &&
		!loadFailed &&
		photos !== undefined &&
		(photos.length > 0 || uploading > 0);
});
const currentPlaceId = $derived(placeId);
$effect(() => {
	const id = currentPlaceId;
	photos = undefined;
	loadFailed = false;
	viewerIndex = null;
	// The dialog is per place: don't reopen it on the next place's photos
	reorderOpen = false;
	// Untracked: a refreshed page data (a comment posted) must not reset an
	// open viewer; a new place brings its own photos with its new id
	const preloaded = untrack(() => initialPhotos);
	if (preloaded) {
		photos = preloaded;
		// Untracked as the fetch's answer is: opening the viewer reads the
		// photos this effect just wrote
		untrack(() => openFromDeepLink(preloaded));
		return;
	}
	fetchPlacePhotos(id)
		.then((list) => {
			if (id !== placeId) return;
			photos = list;
			openFromDeepLink(list);
		})
		.catch((error) => {
			console.error("place photos: failed to load", error);
			if (id !== placeId) return;
			photos = [];
			loadFailed = true;
		});
});

// Mirror the shown photo in ?photo=<id> without a navigation. Plain
// history.replaceState like the map's own hash writer (src/lib/map/mapHash.ts),
// so SvelteKit's page store doesn't re-run the drawer's URL logic.
const syncPhotoParam = (imageId: number | null) => {
	history.replaceState(
		history.state,
		"",
		withPhotoParam(window.location.href, imageId),
	);
};

// How the open viewer was opened: All photos takes the focus back on close
let openedVia: PlacePhotoOpenVia = "tile";

const openViewer = (index: number, via: PlacePhotoOpenVia = "tile") => {
	viewerIndex = index;
	openedVia = via;
	trackEvent("place_photo_open", { source, index, via });
	if (photos?.[index]) syncPhotoParam(photos[index].id);
};

// The lead knows which of its tiles are on screen
const focusTile = (index: number) => {
	lead?.focusPhoto(index);
};

// Close the viewer and drop ?photo= from the URL
const dismissViewer = () => {
	viewerIndex = null;
	syncPhotoParam(null);
};

// Focus the tile of the photo that was on screen: works for deep-link
// opens too, and on macOS Safari, where a click doesn't focus the link.
// Opened from All photos: back to that button, like any dialog's opener.
const closeViewer = async (index: number) => {
	// Already reset by a place switch in the reused drawer: the old viewer's
	// late close must not pull focus to the new place's tiles
	if (viewerIndex === null) return;
	dismissViewer();
	await tick();
	if (openedVia === "all" && lead?.focusAllPhotos()) return;
	focusTile(index);
};

// A photo deleted from the viewer: drop it, close the viewer, and focus the
// tile that took its place (or the new last one)
const handlePhotoDeleted = async (imageId: number, index: number) => {
	// Stale: the drawer switched place while the delete was in flight. The
	// old viewer's callback must not touch the new place's URL or focus.
	if (viewerIndex === null || !photos?.some((p) => p.id === imageId)) return;
	photos = photos.filter((p) => p.id !== imageId);
	dismissViewer();
	await tick();
	// No photos left: the empty-state add button takes the focus
	if (photos.length) focusTile(Math.min(index, photos.length - 1));
	else addButton?.focus();
};

// ?photo=<id> opens the viewer once the photos are in. An id that isn't
// one of this place's public photos is ignored and dropped from the URL.
const openFromDeepLink = (list: PlaceImage[]) => {
	const target = deepLinkTarget(list, window.location.search);
	if (!target) return;
	if ("stale" in target) syncPhotoParam(null);
	else openViewer(target.index, "deeplink");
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
	// The toast sits above the viewer: close it first so its photo list
	// can't change underneath it
	if (id === placeId && viewerIndex !== null) dismissViewer();
	const { removed, complete } = await undoUploads(
		id,
		stored.map((p) => p.id),
		client,
	);
	if (id === placeId) {
		photos = (photos ?? []).filter((p) => !removed.includes(p.id));
	}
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
	reorderOpen = true;
};

// A finished upload, a reorder save or a 409 reload can land while a photo
// is open. The viewer keeps its slides and index, so a new list under it
// would point Delete and Copy link at another photo: close it first
const replacePhotos = (list: PlaceImage[]) => {
	if (viewerIndex !== null) dismissViewer();
	photos = list;
};

// id: the place the failed save was for; after a switch there's nothing to
// reload, the new place fetched its own photos
const handleReorderConflict = (id: number) => {
	if (id !== placeId) return;
	fetchPlacePhotos(id)
		.then((list) => {
			if (id === placeId) replacePhotos(list);
		})
		.catch((error) => {
			console.error("place photos: failed to reload", error);
		});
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

	const id = placeId;
	uploading += batch.length;
	showUploadSpot();
	const { stored, failed } = await uploadPlacePhotos(
		batch,
		async (file) => uploadPlacePhoto(id, await prepareUpload(file), client),
		() => {
			uploading -= 1;
		},
	);

	if (stored.length) {
		if (id === placeId) {
			replacePhotos(prependUploaded(stored, photos));
			showUploadSpot();
		}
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

{#if loadFailed}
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
			{uploadSpot}
			{canAdd}
			highlightClass={highlightAdd ? HIGHLIGHT_ADD_CLASS : ''}
			{source}
			onOpen={openViewer}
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
		<span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-link dark:bg-white/10">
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
				class="ml-auto flex w-fit shrink-0 items-center gap-1.5 rounded-xl bg-link px-4 py-2 text-sm font-semibold whitespace-nowrap text-white max-sm:hidden"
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
		bind:open={reorderOpen}
		{placeId}
		{photos}
		{source}
		onSaved={(list, id) => {
			// A save that lands after a switch to another place is that place's
			if (id === placeId) replacePhotos(list);
		}}
		onConflict={handleReorderConflict}
	/>
{/if}

{#if photos?.length && viewerIndex !== null}
	<PlacePhotoViewer
		{placeId}
		{placeName}
		{photos}
		startIndex={viewerIndex}
		thumbHeight={tileHeight}
		{source}
		onIndexChange={(i) => syncPhotoParam(photos?.[i]?.id ?? null)}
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
