export type PlaceComment = {
	id: number;
	text: string;
	anonymous: boolean;
	// Present only for public comments posted by an authenticated user.
	user_id?: number;
	created_at: string;
};
