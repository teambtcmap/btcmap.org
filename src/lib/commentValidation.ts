// The rule for a place comment (#1406, #1410), shared by the place page's
// comment box and the comment form: an empty or blank one is marked on the
// field, not toasted.

export type CommentInput = { comment: string };
export type CommentErrors = { comment?: "required" };

export const COMMENT_FIELD_ORDER = ["comment"] as const;

export const validateComment = (input: CommentInput): CommentErrors =>
	input.comment.trim() ? {} : { comment: "required" };
