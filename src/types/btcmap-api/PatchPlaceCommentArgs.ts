export type PatchPlaceCommentArgs = {
	anonymous?: boolean;
	// Set to `null` to un-delete a soft-deleted comment. Omit to leave the
	// deletion state unchanged.
	deleted_at?: string | null;
};
