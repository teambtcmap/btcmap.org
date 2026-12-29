export type PlaceCommentListItem = {
	id: number;
	place_id: number;
	text: string;
	anonymous: boolean;
	// Present only for public comments that were posted by an authenticated
	// user. Omitted for anonymous comments and legacy rows without an author.
	user_id?: number;
	created_at: string;
	updated_at: string;
	deleted_at?: string;
};
