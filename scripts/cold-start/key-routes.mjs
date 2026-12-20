// The routes people land on from a shared link, a search result or a social
// preview: the first page of their visit, with nothing cached. Their cold start
// is guarded in CI (docs/key-routes.md). Keep this list and the table in that
// doc in step.
//
// `ready` is when the route has shown what the visitor came for: an element
// matching `selector` is on screen and, when `text` is set, contains it. It is
// the number to watch, more than LCP: a skeleton can be the largest paint
// while the content behind it is still loading.
export const KEY_ROUTES = [
	{
		name: "Place page",
		path: "/merchant/11274",
		ready: { selector: "h1", text: "Friedel Richter" },
	},
	{
		name: "Place page, no photos",
		path: "/merchant/6556",
		ready: { selector: "h1", text: "Kiosk 87" },
	},
	{
		name: "Map drawer link",
		path: "/map?merchant=6556#15/53.55573/10.00825",
		ready: { selector: '[role="dialog"]', text: "Kiosk 87" },
	},
	{
		name: "Community page",
		path: "/community/bitcoin-bulgaria/merchants",
		ready: { selector: '#latest a[href*="/merchant/"], #latest p' },
	},
	{
		name: "Country page",
		path: "/country/za/merchants",
		ready: { selector: '#latest a[href*="/merchant/"], #latest p' },
	},
	{
		name: "Home",
		path: "/",
		ready: { selector: "h1" },
	},
];
