<script lang="ts">
import { tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";

import type { PlacePhotoSource } from "#lib/analytics.js";
import { trackEvent, trackFailure } from "#lib/analytics.js";
import { errorStatus } from "#lib/apiError.js";
import type { AuthedClient } from "#lib/authedApi.js";
import { authedClient } from "#lib/authedApi.js";
import type { CurrentUser } from "#lib/currentUser.js";
import { fetchCurrentUser } from "#lib/currentUser.js";
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import type { StripScrollState } from "#lib/placePhotos.js";
import {
	canReorderPhotos,
	deepLinkTarget,
	fetchPlacePhotos,
	firstUnarrangedIndex,
	leadSlideIndex,
	MAX_PHOTOS_PER_PICK,
	photoAuthorName,
	photoLeadGrid,
	photoPagePath,
	placePhotoUrl,
	prepareUpload,
	prependUploaded,
	splitPick,
	stripScrollState,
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
import LocalTime from "$components/LocalTime.svelte";
import PlacePhotoReorder from "$components/PlacePhotoReorder.svelte";
import PlacePhotoViewer from "$components/PlacePhotoViewer.svelte";
import Skeleton from "$components/Skeleton.svelte";

import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

// Community photos for a place, with a full-screen viewer and a one-row
// invitation when there are no photos yet (#1469).
// drawer: a "Photos N · Add photo" header over a strip of thumbnails.
// page: the photos lead (#1779). Below lg the first photo fills the width
// and swipes on to the rest, with a counter; at lg+ a grid, the first photo
// large and up to two beside it, with Add photo and All photos on the last.
type Props = {
	placeId: number;
	// Shown in the viewer's caption, so a shared photo says where it is
	placeName: string;
	// page: the photo lead (see above). drawer: square 88px tiles. Both get
	// scroll chevrons on pointer devices.
	layout?: PlaceLayout;
	// Deleted places keep their photos but take no new ones
	canAdd?: boolean;
	// Where the photo/add analytics events came from
	source: PlacePhotoSource;
};

let {
	placeId,
	placeName,
	layout = "page",
	canAdd = true,
	source,
}: Props = $props();

// Strip tiles, the skeleton and the viewer's filmstrip
const tileHeight = $derived(layout === "drawer" ? 88 : 112);

// undefined = loading, [] = none
let photos = $state<PlaceImage[] | undefined>(undefined);
let uploading = $state(0);
let viewerIndex = $state<number | null>(null);
let fileInput = $state<HTMLInputElement>();
let strip = $state<HTMLDivElement>();
// The page lead's counter, below lg: the photo the strip shows
let leadIndex = $state(0);
// The All photos button on the lg+ grid: focus goes back to it when the
// viewer closes on a photo the grid doesn't show
let allPhotosButton = $state<HTMLButtonElement>();
const tileEls: HTMLAnchorElement[] = $state([]);
let scrollState = $state<StripScrollState>({
	canScrollBack: false,
	canScrollForward: false,
});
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
// The lg+ grid's own Add photo: the header's is hidden there
let gridAddButton = $state<HTMLButtonElement>();
let highlightAdd = $state(false);
// Briefly marks whichever add control is on screen after sign-in
const HIGHLIGHT_ADD_CLASS = "animate-pulse bg-link/10 ring-2 ring-link";
// Add photo and All photos on the lg+ grid's last tile
const LEAD_PILL_CLASS =
	"flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-primary shadow-md transition-colors hover:bg-white dark:bg-dark/90 dark:text-white dark:hover:bg-dark";
const loadedIds = new SvelteSet<number>();
// Hover captions' relative date, in the app's language

// The map drawer reuses this component across merchants, so refetch on
// every placeId change and drop answers for a place we already left.
// Through a $derived: a legacy parent's prop getter (placeId={merchant.id})
// makes every refresh of its merchant object a dependency, and re-running
// on the same id would close an open viewer (e.g. a ?photo= deep link).
// A failed load hides the strip: "Be the first to add a photo" would be a
// false claim about a place whose photos just didn't arrive
let loadFailed = $state(false);
const currentPlaceId = $derived(placeId);
$effect(() => {
	const id = currentPlaceId;
	photos = undefined;
	loadFailed = false;
	viewerIndex = null;
	leadIndex = 0;
	// The dialog is per place: don't reopen it on the next place's photos
	reorderOpen = false;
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

// Keep odd panoramas and tall shots from blowing up the strip; the drawer
// uses square tiles for an even rhythm in its narrow column
const tileWidth = (photo: PlaceImage) =>
	layout === "drawer"
		? tileHeight
		: Math.round(
				tileHeight * Math.min(1.8, Math.max(0.6, photo.width / photo.height)),
			);

const updateScrollState = () => {
	if (!strip) return;
	scrollState = stripScrollState(strip);
	if (layout !== "page") return;
	const start = strip.getBoundingClientRect().left;
	leadIndex = leadSlideIndex(
		tileEls
			.slice(0, photos?.length ?? 0)
			.map((tile) => (tile?.getBoundingClientRect().left ?? 0) - start),
	);
};

// Hidden tiles can't take focus: the lg+ grid hides all but the first three
const isShown = (element: HTMLElement | undefined) =>
	!!element && element.getClientRects().length > 0;

// Focus a photo's tile, or All photos when the grid doesn't show that photo
const focusTile = (index: number) => {
	const tile = tileEls[index];
	if (isShown(tile)) tile.focus();
	else allPhotosButton?.focus();
};

// The page shows one of two Add photo buttons: the header's below lg, the
// grid's at lg+
const shownAddButton = () =>
	[addButton, gridAddButton].find(isShown) ?? addButton;

// Re-measure when the tiles change or the strip resizes
$effect(() => {
	void photos?.length;
	void uploading;
	if (!strip) return;
	updateScrollState();
	const observer = new ResizeObserver(updateScrollState);
	observer.observe(strip);
	return () => observer.disconnect();
});

// The edge fades blend into what's behind the strip: the drawer's white
// panel, or the page's teal background
const fadeTo = $derived(
	layout === "drawer" ? "to-white dark:to-dark" : "to-teal dark:to-dark",
);

const scrollStrip = (direction: "back" | "forward") => {
	trackEvent("place_photo_strip_scroll", { source, direction });
	const step = (strip?.clientWidth ?? 0) * 0.8;
	strip?.scrollBy({
		left: direction === "forward" ? step : -step,
		behavior: "smooth",
	});
};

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

const openViewer = (
	index: number,
	via: "tile" | "deeplink" | "all" = "tile",
) => {
	viewerIndex = index;
	trackEvent("place_photo_open", { source, index, via });
	if (photos?.[index]) syncPhotoParam(photos[index].id);
};

// Plain left clicks open the viewer in place; modified clicks (new tab or
// window) stay with the browser. Capture phase, on the element itself, so
// preventDefault lands before SvelteKit's link router sees the click.
const handleTileClick = (event: MouseEvent, index: number) => {
	if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	event.preventDefault();
	openViewer(index);
};

// Close the viewer and drop ?photo= from the URL
const dismissViewer = () => {
	viewerIndex = null;
	syncPhotoParam(null);
};

// Focus the tile of the photo that was on screen: works for deep-link
// opens too, and on macOS Safari, where a click doesn't focus the link
const closeViewer = async (index: number) => {
	// Already reset by a place switch in the reused drawer: the old viewer's
	// late close must not pull focus to the new place's tiles
	if (viewerIndex === null) return;
	dismissViewer();
	await tick();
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
const handleAddClick = (entry: "header" | "empty" | "grid") => {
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
	const button = shownAddButton();
	button?.scrollIntoView({ block: "nearest", inline: "nearest" });
	button?.focus({ preventScroll: true });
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

// New tiles land at uploadSpot (the strip's start unless an admin arranged
// photos), but scroll snapping re-snaps to the tile that was already snapped
// and pushes them out of view: bring that spot back so the spinner, and then
// the new photo, are seen
const showUploadSpot = async () => {
	await tick();
	if (uploadSpot === 0) {
		strip?.scrollTo({ left: 0 });
		return;
	}
	// The spinner while uploading, the first new photo once it's in
	const spot =
		strip?.querySelector<HTMLElement>("[data-upload-spot]") ??
		tileEls[uploadSpot];
	if (!strip || !spot) return;
	// Sideways only: scrollIntoView would also scroll the page or drawer,
	// pulling back someone who scrolled away while the upload ran
	strip.scrollBy({
		left:
			spot.getBoundingClientRect().left - strip.getBoundingClientRect().left,
	});
};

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

<!-- Uploads in progress, where the new photos will land (uploadSpot). The
     page lead shows them as slides below lg; at lg+ the grid's Add photo
     spins instead, unless there is no photo yet to make a grid -->
{#snippet uploadPlaceholders()}
	{#each { length: uploading } as _placeholder, i (i)}
		<!-- The status sits inside: the list's children stay listitems -->
		<li
			class="shrink-0 snap-start {layout === 'page' ? 'w-full lg:col-span-full lg:row-span-2' : ''} {layout === 'page' && photos?.length ? 'lg:hidden' : ''}"
			data-upload-spot={i === 0 ? '' : undefined}
		>
			<div
				class="flex items-center justify-center bg-gray-100 dark:bg-white/5 {layout === 'page' ? 'aspect-[4/3] w-full lg:aspect-auto lg:h-full lg:rounded-xl' : 'size-(--tile) rounded-xl'}"
			>
				<LoadingStatus label={$_('placePhotos.uploading')} />
				<span class="h-6 w-6 animate-spin rounded-full border-2 border-link border-t-transparent"></span>
			</div>
		</li>
	{/each}
{/snippet}

{#snippet stripChevron(direction: 'back' | 'forward')}
	<!-- No fade on the page lead: its slides are whole photos -->
	{#if layout === 'drawer'}
		<div
			class="pointer-events-none absolute inset-y-0 hidden w-12 from-transparent pointer-fine:block {fadeTo} {direction === 'back' ? 'left-0 bg-gradient-to-l' : 'right-0 bg-gradient-to-r'}"
		></div>
	{/if}
	<button
		type="button"
		onclick={() => scrollStrip(direction)}
		class="absolute top-1/2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-300 bg-white text-primary shadow-md pointer-fine:flex dark:border-white/20 dark:bg-dark dark:text-white {direction === 'back' ? 'left-1' : 'right-1'} {layout === 'page' ? 'lg:hidden!' : ''}"
		aria-label={$_(direction === 'back' ? 'placePhotos.previousPhotos' : 'placePhotos.morePhotos')}
	>
		<Icon w="20" h="20" icon={direction === 'back' ? 'chevron_left' : 'chevron_right'} type="material" />
	</button>
{/snippet}

{#snippet photoTile(photo: PlaceImage, i: number, total: number)}
	<!-- A link: the tile has a real URL (the merchant page with this
	     photo open), so new-tab clicks and "Copy link" just work;
	     plain clicks open the viewer in place -->
	<a
		href={photoPagePath(placeId, photo.id)}
		bind:this={tileEls[i]}
		onclickcapture={(event) => handleTileClick(event, i)}
		class="group relative block overflow-hidden bg-link/50 focus-visible:ring-2 focus-visible:ring-link dark:bg-white/10 {layout === 'page' ? 'aspect-[4/3] w-full focus-visible:ring-inset lg:aspect-auto lg:h-full lg:rounded-xl' : 'h-(--tile) rounded-xl'} {loadedIds.has(photo.id) ? '' : 'animate-pulse'}"
		style:width={layout === 'drawer' ? `${tileWidth(photo)}px` : undefined}
		aria-haspopup="dialog"
	>
		<!-- The alt names the button: it survives translation tools and
		     shows if the image fails -->
		<img
			src={placePhotoUrl(placeId, photo.id, { h: layout === 'page' ? (i === 0 ? 800 : 600) : tileHeight * 2 })}
			alt={$_('placePhotos.photoAlt', { values: { n: i + 1, total } })}
			loading={layout === 'page' && i === 0 ? 'eager' : 'lazy'}
			decoding="async"
			referrerpolicy="no-referrer"
			onload={() => loadedIds.add(photo.id)}
			onerror={() => loadedIds.add(photo.id)}
			class="h-full w-full object-cover transition-opacity duration-300 {loadedIds.has(photo.id) ? 'opacity-100' : 'opacity-0'}"
		/>
		<!-- Hover/focus caption, like the viewer's credit line. aria-hidden:
		     the alt already names the link -->
		<span
			aria-hidden="true"
			class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-4 pb-1.5 text-[11px] leading-tight text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 {layout === 'page' ? 'px-3 pb-2 text-xs' : ''}"
		>
			<!-- The uploader's name alone: portrait tiles on the page and the
			     drawer's 88px squares have no room for "Photo by …" -->
			<span class="block truncate font-semibold">
				{photoAuthorName(photo) ?? $_('placePhotos.communityPhoto')}
			</span>
			{#if layout === 'page'}
				<span class="block truncate text-white/80">
					<LocalTime timestamp={photo.created_at} relative />
				</span>
			{/if}
		</span>
	</a>
{/snippet}

{#if loadFailed}
	<!-- Nothing: see loadFailed -->
{:else if photos === undefined}
	<div
		class="flex gap-2 overflow-hidden"
		style:--tile="{tileHeight}px"
	>
		<LoadingStatus />
		{#each [0, 1, 2] as i (i)}
			<Skeleton class="size-(--tile) shrink-0 rounded-xl" />
		{/each}
	</div>
{:else if photos.length || uploading}
	{@const grid = photoLeadGrid(photos.length)}
	<section aria-labelledby="place-photos-{placeId}-{layout}">
		<!-- At lg+ the page grid carries Add photo and the count (All photos),
		     so the header stays only to offer Reorder -->
		<div
			class="mb-2 flex items-center justify-between gap-3 {layout === 'page' && !showReorder ? 'lg:hidden' : ''}"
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
						class="-mx-2 -my-1.5 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-link transition-colors hover:bg-link/10 {highlightAdd ? HIGHLIGHT_ADD_CLASS : ''} {layout === 'page' && photos.length ? 'lg:hidden' : ''}"
					>
						<Icon w="20" h="20" icon="add_a_photo" type="material" />
						{$_('placePhotos.add')}
					</button>
				</div>
			{/if}
		</div>

		<!-- The page strip bleeds to the screen edge below lg; the bleed sits on
		     this wrapper so the chevrons and fades line up with the strip's edges -->
		<div class="relative {layout === 'page' ? '-mx-4 lg:mx-0' : ''}">
			<div
				bind:this={strip}
				onscroll={updateScrollState}
				class="flex snap-x overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden {layout === 'page' ? 'snap-mandatory lg:overflow-visible' : 'gap-2 pb-1'}"
				style:--tile="{tileHeight}px"
			>
				<!-- role="list": Tailwind's list-style: none makes Safari/VoiceOver drop
				     the implicit list role, and with it "list, 6 items" -->
				<ul
					role="list"
					class="flex {layout === 'page' ? `w-full lg:grid lg:grid-rows-[200px_200px] lg:gap-2 ${grid.columns === 2 ? 'lg:grid-cols-[2fr_1fr]' : 'lg:grid-cols-1'}` : 'gap-2'}"
				>
					{#each photos as photo, i (photo.id)}
						{#if i === uploadSpot}
							{@render uploadPlaceholders()}
						{/if}
						{#if layout === 'page'}
							<!-- The grid's first tile, and a lone second one, span both rows;
							     the photos past the grid stay in the phone's swipe -->
							<li
								class="relative w-full shrink-0 snap-start {i === 0 || (i === 1 && grid.tiles === 2) ? 'lg:row-span-2' : ''} {i >= grid.tiles ? 'lg:hidden' : ''}"
							>
								{@render photoTile(photo, i, photos.length)}
								{#if i === grid.tiles - 1}
									<!-- Beside the link, not in it: a link can't hold buttons -->
									<div class="absolute right-3 bottom-3 left-3 hidden flex-wrap justify-end gap-2 lg:flex">
										{#if canAdd}
											<button
												bind:this={gridAddButton}
												type="button"
												onclick={() => handleAddClick('grid')}
												class="{LEAD_PILL_CLASS} {highlightAdd ? HIGHLIGHT_ADD_CLASS : ''}"
											>
												{#if uploading}
													<LoadingStatus label={$_('placePhotos.uploading')} />
													<span class="h-4 w-4 animate-spin rounded-full border-2 border-link border-t-transparent"></span>
												{:else}
													<Icon w="18" h="18" icon="add_a_photo" type="material" />
												{/if}
												{$_('placePhotos.add')}
											</button>
										{/if}
										<button
											bind:this={allPhotosButton}
											type="button"
											onclick={() => openViewer(0, 'all')}
											aria-haspopup="dialog"
											class={LEAD_PILL_CLASS}
										>
											<Icon w="18" h="18" icon="photo_library" type="material" />
											{$_('placePhotos.allPhotos', { values: { count: photos.length } })}
										</button>
									</div>
								{/if}
							</li>
						{:else}
							<li class="shrink-0 snap-start">
								{@render photoTile(photo, i, photos.length)}
							</li>
						{/if}
					{/each}
					{#if uploadSpot === photos.length}
						{@render uploadPlaceholders()}
					{/if}
				</ul>
			</div>

			<!-- The phone lead's place in the photos. aria-hidden: each photo's
			     alt already says "Photo 2 of 5" -->
			{#if layout === 'page' && photos.length > 1}
				<span
					aria-hidden="true"
					class="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums lg:hidden"
				>
					{leadIndex + 1} / {photos.length}
				</span>
			{/if}

			<!-- Pointer devices only: touch users swipe, and a fade over a
			     swipeable strip would just hide part of a photo -->
			{#if scrollState.canScrollBack}
				{@render stripChevron('back')}
			{/if}
			{#if scrollState.canScrollForward}
				{@render stripChevron('forward')}
			{/if}
		</div>
	</section>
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
