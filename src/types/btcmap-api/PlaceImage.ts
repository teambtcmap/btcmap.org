import type { PlaceImageAuthor } from "./PlaceImageAuthor";

export type PlaceImage = {
	id: number;
	place_id: number;
	type: string;
	width: number;
	height: number;
	size_bytes: number;
	created_at: string;
	created_by?: number;
	author?: PlaceImageAuthor;
	// Admin-chosen display slot, from 0. Omitted for images never ordered;
	// lists put those after the ordered ones, newest first.
	position?: number;
};
