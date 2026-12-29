export type PostPlaceCommentArgs = {
	place_id: string;
	comment: string;
	// Publish without exposing the author. Defaults to `true` when omitted.
	// The author's user id is still recorded for authorized requests.
	anonymous?: boolean;
};
