// Uploader of a place image, exposed as a nested `author` object so clients
// can migrate off the top-level `created_by` id (which is kept for backwards
// compatibility).
export type PlaceImageAuthor = { id: number; name: string };
