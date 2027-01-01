import { untrack } from "svelte";

import type { PlacePhotoOpenVia, PlacePhotoSource } from "#lib/analytics.js";
import { trackEvent } from "#lib/analytics.js";
import {
	deepLinkTarget,
	fetchPlacePhotos,
	firstUnarrangedIndex,
	prependUploaded,
	withPhotoParam,
} from "#lib/placePhotos.js";

import type { PlaceImage } from "$types/btcmap-api/PlaceImage";

// Where the open photo is mirrored: ?photo=<id> in the address bar
export type PhotoUrl = {
	search: () => string;
	setPhoto: (imageId: PlaceImage["id"] | null) => void;
};

// Plain history.replaceState like the map's own hash writer
// (src/lib/map/mapHash.ts), so SvelteKit's page store doesn't re-run the
// drawer's URL logic
const browserUrl: PhotoUrl = {
	search: () => window.location.search,
	setPhoto: (imageId) =>
		history.replaceState(
			history.state,
			"",
			withPhotoParam(window.location.href, imageId),
		),
};

type Options = {
	placeId: () => number;
	// The page's photos, loaded with its HTML; null or unset: fetched here
	initialPhotos: () => PlaceImage[] | null | undefined;
	source: () => PlacePhotoSource;
	fetchPhotos?: (placeId: number) => Promise<PlaceImage[]>;
	url?: PhotoUrl;
};

// A place's community photos (#1469) and the viewer over them: what
// PlacePhotos draws, minus the DOM. The map drawer reuses one instance across
// places, so every answer that comes back (a fetch, an upload, an undo, a
// reorder) is checked against the place on screen when it lands.
//
// Call it while the component is set up: the load runs in an $effect.
export const createPlacePhotos = ({
	placeId,
	initialPhotos,
	source,
	fetchPhotos = fetchPlacePhotos,
	url = browserUrl,
}: Options) => {
	// undefined = loading, [] = none
	let photos = $state<PlaceImage[] | undefined>(
		untrack(() => initialPhotos() ?? undefined),
	);
	// A failed load hides the photos: "Be the first to add a photo" would be a
	// false claim about a place whose photos just didn't arrive
	let loadFailed = $state(false);
	let uploading = $state(0);
	let viewerIndex = $state<number | null>(null);
	let reorderOpen = $state(false);
	// How the open viewer was opened: All photos takes the focus back on close
	let openedVia: PlacePhotoOpenVia = "tile";

	// Through a $derived: a legacy parent's prop getter (placeId={merchant.id})
	// makes every refresh of its merchant object a dependency, and re-running
	// on the same id would close an open viewer (e.g. a ?photo= deep link)
	const currentPlaceId = $derived(placeId());
	const isCurrent = (id: number) => id === untrack(placeId);

	const open = (index: number, via: PlacePhotoOpenVia = "tile") => {
		viewerIndex = index;
		openedVia = via;
		trackEvent("place_photo_open", { source: source(), index, via });
		if (photos?.[index]) url.setPhoto(photos[index].id);
	};

	const dismiss = () => {
		viewerIndex = null;
		url.setPhoto(null);
	};

	// A finished upload, a reorder save or a 409 reload can land while a photo
	// is open. The viewer keeps its slides and index, so a new list under it
	// would point Delete and Copy link at another photo: close it first
	const replace = (list: PlaceImage[]) => {
		if (viewerIndex !== null) dismiss();
		photos = list;
	};

	// ?photo=<id> opens the viewer once the photos are in. An id that isn't
	// one of this place's public photos is ignored and dropped from the URL.
	const openFromDeepLink = (list: PlaceImage[]) => {
		const target = deepLinkTarget(list, url.search());
		if (!target) return;
		if ("stale" in target) url.setPhoto(null);
		else open(target.index, "deeplink");
	};

	$effect(() => {
		const id = currentPlaceId;
		photos = undefined;
		loadFailed = false;
		viewerIndex = null;
		// The dialog is per place: don't reopen it on the next place's photos
		reorderOpen = false;
		// Untracked: refreshed page data (a comment posted) must not reset an
		// open viewer; a new place brings its own photos with its new id
		const preloaded = untrack(initialPhotos);
		if (preloaded) {
			photos = preloaded;
			// Untracked as the fetch's answer is: opening the viewer reads the
			// photos this effect just wrote
			untrack(() => openFromDeepLink(preloaded));
			return;
		}
		fetchPhotos(id)
			.then((list) => {
				if (!isCurrent(id)) return;
				photos = list;
				openFromDeepLink(list);
			})
			.catch((error) => {
				console.error("place photos: failed to load", error);
				if (!isCurrent(id)) return;
				photos = [];
				loadFailed = true;
			});
	});

	// Uploads land where the API will list them: after the photos an admin
	// arranged, before the rest
	const uploadSpot = $derived(firstUnarrangedIndex(photos));
	// The photos, or a pending upload's tile, are on screen
	const showing = $derived(
		!loadFailed && photos !== undefined && (photos.length > 0 || uploading > 0),
	);

	return {
		get photos() {
			return photos;
		},
		get loadFailed() {
			return loadFailed;
		},
		get uploading() {
			return uploading;
		},
		get uploadSpot() {
			return uploadSpot;
		},
		get showing() {
			return showing;
		},
		get viewerIndex() {
			return viewerIndex;
		},
		get reorderOpen() {
			return reorderOpen;
		},
		set reorderOpen(value: boolean) {
			reorderOpen = value;
		},
		open,
		dismiss,
		// The viewer swiped to another photo
		shown(index: number) {
			url.setPhoto(photos?.[index]?.id ?? null);
		},
		// How the viewer was opened, or null when a place switch already reset
		// it: the old viewer's late close must not pull focus to the new place
		close(): PlacePhotoOpenVia | null {
			if (viewerIndex === null) return null;
			dismiss();
			return openedVia;
		},
		// A photo deleted from the viewer. false: stale, the drawer switched
		// place while the delete was in flight, so nothing may move the focus
		deleted(imageId: PlaceImage["id"]): boolean {
			if (viewerIndex === null || !photos?.some((p) => p.id === imageId)) {
				return false;
			}
			photos = photos.filter((p) => p.id !== imageId);
			dismiss();
			return true;
		},
		// Starts a pick of `count` files and returns the place it is for
		startUpload(count: number): number {
			uploading += count;
			return untrack(placeId);
		},
		// One file of the pick settled, stored or failed
		uploadSettled() {
			uploading -= 1;
		},
		// The pick's stored photos. false: the place changed, nothing to show
		uploaded(id: number, stored: PlaceImage[]): boolean {
			if (!isCurrent(id)) return false;
			replace(prependUploaded(stored, photos));
			return true;
		},
		// "Undo" on the upload toast, before the delete goes out: the toast
		// sits above the viewer, so close it while its list can still change
		undoing(id: number) {
			if (isCurrent(id) && viewerIndex !== null) dismiss();
		},
		undone(id: number, removed: PlaceImage["id"][]) {
			if (isCurrent(id)) {
				photos = (photos ?? []).filter((p) => !removed.includes(p.id));
			}
		},
		// A save that lands after a switch to another place is that place's
		reorderSaved(list: PlaceImage[], id: number) {
			if (isCurrent(id)) replace(list);
		},
		// The order changed under the dialog (409): reload it. After a switch
		// there's nothing to reload, the new place fetched its own photos
		reorderConflict(id: number) {
			if (!isCurrent(id)) return;
			fetchPhotos(id)
				.then((list) => {
					if (isCurrent(id)) replace(list);
				})
				.catch((error) => {
					console.error("place photos: failed to reload", error);
				});
		},
	};
};
