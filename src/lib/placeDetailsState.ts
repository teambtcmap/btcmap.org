// Where a drawer's load of a place's details stands. Until they are in, the
// drawer shows the bulk-feed row, which lacks verified_at, opening hours and
// phone: a rule about a missing field must wait, and give up when the load
// failed and left the bulk row in place. The place page has its details
// from the server and passes DETAILS_LOADED.
export type DetailsState = { loading: boolean; failed: boolean };

export const DETAILS_LOADED: DetailsState = { loading: false, failed: false };

export const detailsIn = (details: DetailsState): boolean =>
	!details.loading && !details.failed;
