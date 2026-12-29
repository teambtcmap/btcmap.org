export type PlaceCommentQuote = {
	// The price that applies to the caller: the admin price for an admin or
	// root token, the regular comment price otherwise.
	quote_sat: number;
	// The discounted comment price for admins and roots.
	admin_quote_sat: number;
};
