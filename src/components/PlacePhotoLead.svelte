<script lang="ts">
import type { Snippet } from "svelte";
import { tick } from "svelte";
import { SvelteSet } from "svelte/reactivity";

import type {
	PlacePhotoAddEntry,
	PlacePhotoOpenVia,
	PlacePhotoSource,
} from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import { _ } from "#lib/i18n/index.js";
import type { PlaceLayout } from "#lib/placeLayout.js";
import type { StripScrollState } from "#lib/placePhotos.js";
import {
	leadSlideIndex,
	opensInPlace,
	photoAuthorName,
	photoLeadGrid,
	photoPagePath,
	placePhotoSrcset,
	stripScrollState,
} from "#lib/placePhotos.js";
import Icon from "$components/Icon.svelte";
import LoadingStatus from "$components/LoadingStatus.svelte";
import LocalTime from "$components/LocalTime.svelte";
import StripChevron from "$components/StripChevron.svelte";

import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

// The photo lead (#1779). On the page below lg, and in the map drawer at
// every width, the first photo fills the width and swipes on to the rest,
// with a counter. On the page at lg+ a grid: the first photo large over two
// 200px rows, up to two beside it, with Add photo and All photos (N) on the
// last tile. PlacePhotos owns the data, the uploads and the viewer; this
// draws the photos and reports clicks.
type Props = {
	placeId: number;
	// drawer: the swipe alone, inside the drawer's padding, rounded. The
	// drawer is phone-wide on desktop too, so the grid never applies there.
	layout: PlaceLayout;
	photos: PlaceImage[];
	// Uploads in flight and where their photos will land (see PlacePhotos)
	uploading: number;
	uploadSpot: number;
	canAdd: boolean;
	// Marks the grid's Add photo after sign-in, like the header's
	highlightClass: string;
	source: PlacePhotoSource;
	onOpen: (index: number, via: PlacePhotoOpenVia) => void;
	onAdd: (entry: PlacePhotoAddEntry) => void;
	// The page below lg: drawn on the lead photo's top-left corner (Save)
	photoAction?: Snippet;
};

let {
	placeId,
	layout,
	photos,
	uploading,
	uploadSpot,
	canAdd,
	highlightClass,
	source,
	onOpen,
	onAdd,
	photoAction,
}: Props = $props();

const grid = $derived(photoLeadGrid(photos.length));

let strip = $state<HTMLDivElement>();
let slideList = $state<HTMLUListElement>();
const tileEls: HTMLAnchorElement[] = $state([]);
let addButton = $state<HTMLButtonElement>();
// The page's Add photo on the phone's lead photo
let stripAddButton = $state<HTMLButtonElement>();
let allPhotosButton = $state<HTMLButtonElement>();
let scrollState = $state<StripScrollState>({
	canScrollBack: false,
	canScrollForward: false,
});
// The photo the phone strip shows, or null while an upload slide is in view
let shownPhoto = $state<number | null>(0);
const loadedIds = new SvelteSet<number>();

// Every slide counts, upload spinners too, so the counter hides over one
// instead of naming the photo beside it
const updateScrollState = () => {
	if (!strip || !slideList) return;
	scrollState = stripScrollState(strip);
	const start = strip.getBoundingClientRect().left;
	const slides = Array.from(slideList.children) as HTMLElement[];
	if (!slides.length) return;
	const slide =
		slides[
			leadSlideIndex(
				slides.map((el) => el.getBoundingClientRect().left - start),
			)
		];
	const index = slide.dataset.photoIndex;
	shownPhoto = index === undefined ? null : Number(index);
};

// Re-measure when the slides change or the strip resizes
$effect(() => {
	void photos.length;
	void uploading;
	if (!strip) return;
	updateScrollState();
	const observer = new ResizeObserver(updateScrollState);
	observer.observe(strip);
	return () => observer.disconnect();
});

const scrollStrip = (direction: "back" | "forward") => {
	trackEvent("place_photo_strip_scroll", { source, direction });
	const step = (strip?.clientWidth ?? 0) * 0.8;
	strip?.scrollBy({
		left: direction === "forward" ? step : -step,
		behavior: "smooth",
	});
};

// Capture phase, on the link itself, so preventDefault lands before
// SvelteKit's link router sees the click
const handleTileClick = (event: MouseEvent, index: number) => {
	if (!opensInPlace(event)) return;
	event.preventDefault();
	onOpen(index, "tile");
};

// display: none takes no focus: the grid hides all but its first tiles,
// and the phone strip hides the grid's buttons
const isShown = (element: HTMLElement | undefined): element is HTMLElement =>
	!!element && element.getClientRects().length > 0;

// Focus a photo's tile, or All photos when the grid doesn't show that photo.
// On the phone strip, focus also scrolls that photo into view.
export const focusPhoto = (index: number) => {
	const tile = tileEls[index];
	if (isShown(tile)) tile.focus();
	else allPhotosButton?.focus();
};

// All photos, when it's on screen (lg+). false: the caller focuses a tile
export const focusAllPhotos = (): boolean => {
	if (!isShown(allPhotosButton)) return false;
	allPhotosButton.focus();
	return true;
};

// The grid's Add photo, when it's the one on screen (lg+). false: the
// caller falls back to the header's
export const focusAdd = (): boolean => {
	const shown = [addButton, stripAddButton].find(isShown);
	if (!shown) return false;
	shown.scrollIntoView({ block: "nearest", inline: "nearest" });
	shown.focus({ preventScroll: true });
	return true;
};

// New slides land at uploadSpot, but scroll snapping re-snaps to the slide
// that was already snapped: bring that spot back so the spinner, and then
// the new photo, are seen. Sideways only: scrollIntoView would also scroll
// the page, pulling back someone who scrolled away while the upload ran.
export const showUploadSpot = async () => {
	await tick();
	if (!strip) return;
	if (uploadSpot === 0) {
		strip.scrollTo({ left: 0 });
		return;
	}
	const spot =
		strip.querySelector<HTMLElement>("[data-upload-spot]") ??
		tileEls[uploadSpot];
	if (!spot) return;
	strip.scrollBy({
		left:
			spot.getBoundingClientRect().left - strip.getBoundingClientRect().left,
	});
};

// Add photo and All photos on the grid's last tile. Labels wrap: they're
// three words in fr, es, it and pt-BR, and the tile can be narrow
const PILL_CLASS =
	"flex w-fit items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-left text-sm font-semibold text-primary shadow-md transition-colors hover:bg-white dark:bg-dark/90 dark:text-white dark:hover:bg-dark";
// Below lg: a 4:3 photo across the screen, capped so a tablet's isn't
// taller than the screen. lg+: the grid cell.
const PAGE_SLIDE_SIZE_CLASS =
	"aspect-[4/3] max-h-[28rem] w-full lg:aspect-auto lg:h-full lg:max-h-none";
// The breakpoint classes below answer the viewport, not the drawer's width:
// in the drawer they are left out. 16:9 there: a 4:3 photo took most of a
// phone's sheet.
const page = $derived(layout === "page");
const slideSize = $derived(
	page ? PAGE_SLIDE_SIZE_CLASS : "aspect-video w-full rounded-xl",
);
const slideCorners = $derived(page ? "lg:rounded-xl" : "rounded-xl");
</script>

{#snippet uploadSpinner(size: 'slide' | 'pill')}
	<LoadingStatus label={$_('placePhotos.uploading')} />
	<span
		class="animate-spin rounded-full border-2 border-link border-t-transparent {size === 'slide' ? 'h-6 w-6' : 'h-4 w-4'}"
	></span>
{/snippet}

<!-- Uploads in progress, as slides where the new photos will land
     (uploadSpot). At lg+ the grid's Add photo spins instead, unless there is
     no photo yet to make a grid. -->
{#snippet uploadPlaceholders()}
	{#each { length: uploading } as _placeholder, i (i)}
		<!-- The status sits inside: the list's children stay listitems -->
		<li
			class="w-full shrink-0 snap-start {page ? `lg:col-span-full lg:row-span-2 ${photos.length ? 'lg:hidden' : ''}` : ''}"
			data-upload-spot={i === 0 ? '' : undefined}
		>
			<div class="flex items-center justify-center bg-gray-100 dark:bg-white/5 {slideCorners} {slideSize}">
				{@render uploadSpinner('slide')}
			</div>
		</li>
	{/each}
{/snippet}

<!-- Full-bleed below lg; the bleed sits on this wrapper so the chevrons and
     the counter line up with the strip's edges -->
<div class="relative {page ? '-mx-4 lg:mx-0' : ''}">
	<div
		bind:this={strip}
		onscroll={updateScrollState}
		class="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden {page ? 'lg:overflow-visible' : ''}"
	>
		<!-- role="list": Tailwind's list-style: none makes Safari/VoiceOver drop
		     the implicit list role, and with it "list, 6 items" -->
		<ul
			bind:this={slideList}
			role="list"
			class="flex w-full {page ? `lg:grid lg:grid-rows-[200px_200px] lg:gap-2 ${grid.columns === 2 ? 'lg:grid-cols-[2fr_1fr]' : 'lg:grid-cols-1'}` : 'gap-2'}"
		>
			{#each photos as photo, i (photo.id)}
				{#if i === uploadSpot}
					{@render uploadPlaceholders()}
				{/if}
				<!-- The first tile, and a lone second one, span both rows; the
				     photos past the grid stay in the phone's swipe -->
				<li
					class="relative w-full shrink-0 snap-start {page && (i === 0 || (i === 1 && grid.tiles === 2)) ? 'lg:row-span-2' : ''} {page && i >= grid.tiles ? 'lg:hidden' : ''}"
					data-photo-index={i}
				>
					<!-- A link: the tile has a real URL (the merchant page with this
					     photo open), so new-tab clicks and "Copy link" just work;
					     plain clicks open the viewer in place. The focus outline sits
					     inside: the strip clips anything outside the slide, and an
					     inset ring would be painted under the photo. -->
					<a
						href={photoPagePath(placeId, photo.id)}
						bind:this={tileEls[i]}
						onclickcapture={(event) => handleTileClick(event, i)}
						class="group relative block overflow-hidden bg-link/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link dark:bg-white/10 {slideCorners} {slideSize}"
						aria-haspopup="dialog"
					>
						<!-- The pulse sits behind the photo, not on the link: the server
						     renders the photo, which shows as it arrives, before the
						     page's script runs -->
						{#if !loadedIds.has(photo.id)}
							<span aria-hidden="true" class="absolute inset-0 animate-pulse bg-link/50 dark:bg-white/10"></span>
						{/if}
						<!-- The alt names the link: it survives translation tools and
						     shows if the image fails -->
						<img
							{...placePhotoSrcset(placeId, photo.id)}
							fetchpriority={i === 0 ? 'high' : undefined}
							alt={$_('placePhotos.photoAlt', { values: { n: i + 1, total: photos.length } })}
							loading={i === 0 ? 'eager' : 'lazy'}
							decoding="async"
							referrerpolicy="no-referrer"
							onload={() => loadedIds.add(photo.id)}
							onerror={() => loadedIds.add(photo.id)}
							class="relative h-full w-full object-cover"
						/>
						<!-- Hover/focus caption, like the viewer's credit line. aria-hidden:
						     the alt already names the link. Not on the tile that carries
						     the grid's buttons, which sit in the same corner. -->
						<span
							aria-hidden="true"
							class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pt-4 pb-2 text-xs leading-tight text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 {page && i === grid.tiles - 1 ? 'lg:hidden' : ''}"
						>
							<span class="block truncate font-semibold">
								{photoAuthorName(photo) ?? $_('placePhotos.communityPhoto')}
							</span>
							<span class="block truncate text-white/80">
								<LocalTime timestamp={photo.created_at} relative />
							</span>
						</span>
					</a>
					{#if page && i === grid.tiles - 1}
						<!-- Beside the link, not in it: a link can't hold buttons -->
						<div class="absolute right-3 bottom-3 left-3 hidden flex-col items-end gap-2 lg:flex">
							{#if canAdd}
								<button
									bind:this={addButton}
									type="button"
									onclick={() => onAdd('grid')}
									class="{PILL_CLASS} {highlightClass}"
								>
									{#if uploading}
										{@render uploadSpinner('pill')}
									{:else}
										<Icon w="18" h="18" icon="add_a_photo" type="material" class="shrink-0" />
									{/if}
									{$_('placePhotos.add')}
								</button>
							{/if}
							<button
								bind:this={allPhotosButton}
								type="button"
								onclick={() => onOpen(0, 'all')}
								aria-haspopup="dialog"
								class={PILL_CLASS}
							>
								<Icon w="18" h="18" icon="photo_library" type="material" class="shrink-0" />
								{$_('placePhotos.allPhotos', { values: { count: photos.length } })}
							</button>
						</div>
					{/if}
				</li>
			{/each}
			{#if uploadSpot === photos.length}
				{@render uploadPlaceholders()}
			{/if}
		</ul>
	</div>

	<!-- The page below lg: Save and Add photo on the photo, so the header
	     and the row under the photo stay free (#1793) -->
	{#if page}
		{#if photoAction}
			<div class="absolute top-3 left-3 z-[1] lg:hidden">{@render photoAction()}</div>
		{/if}
		{#if canAdd}
			<button
				bind:this={stripAddButton}
				type="button"
				onclick={() => onAdd('photo')}
				class="absolute bottom-3 left-3 z-[1] lg:hidden {PILL_CLASS} {highlightClass}"
			>
				{#if uploading}
					{@render uploadSpinner('pill')}
				{:else}
					<Icon w="18" h="18" icon="add_a_photo" type="material" class="shrink-0" />
				{/if}
				{$_('placePhotos.add')}
			</button>
		{/if}
	{/if}

	<!-- The phone's place in the photos, hidden over an upload slide.
	     aria-hidden: each photo's alt already says "Photo 2 of 5" -->
	{#if photos.length > 1 && shownPhoto !== null}
		<span
			aria-hidden="true"
			class="pointer-events-none absolute right-3 bottom-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white tabular-nums {page ? 'lg:hidden' : ''}"
		>
			{shownPhoto + 1} / {photos.length}
		</span>
	{/if}

	<!-- Pointer devices below lg only: touch users swipe, and the grid doesn't
	     scroll. No edge fade: the slides are whole photos, and a fade would
	     dim the one on screen. -->
	<div class={page ? 'lg:hidden' : ''}>
		{#if scrollState.canScrollBack}
			<StripChevron direction="back" onclick={() => scrollStrip('back')} />
		{/if}
		{#if scrollState.canScrollForward}
			<StripChevron direction="forward" onclick={() => scrollStrip('forward')} />
		{/if}
	</div>
</div>
