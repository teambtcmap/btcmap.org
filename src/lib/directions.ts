import type { Place } from "#lib/types.js";

// Where a Navigate link leads (#103). Each platform gets the route its own
// system already knows, so the person's own map app choice applies:
// - android: a geo: link opens the system's app picker, or the app the user
//   chose "Always" for. Large tablets ask for desktop sites and report Linux
//   instead; the touch screen gives them away, as with the iPad
// - ios: geo: has no handler, but the system opens maps.apple.com links in
//   Apple Maps, or in the navigation app EU users can pick as default
// - mac: geo: has no handler either; maps.apple.com goes to a new tab, as
//   browsers other than Safari show Apple Maps on the web
// - other: no system handler to rely on, so OpenStreetMap directions
export type DirectionsPlatform = "android" | "ios" | "mac" | "other";

export type DirectionsPlace = Pick<Place, "lat" | "lon" | "name">;

export const detectDirectionsPlatform = (
	userAgent: string,
	maxTouchPoints: number,
): DirectionsPlatform => {
	if (/Android/i.test(userAgent)) return "android";
	if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
	// iPadOS Safari asks for desktop sites and reports a Mac; only the touch
	// screen tells it apart
	if (/Macintosh/i.test(userAgent)) return maxTouchPoints > 1 ? "ios" : "mac";
	// A touchscreen Linux laptop lands here too and gets geo:, which GNOME
	// Maps handles; ChromeOS reports CrOS, not Linux
	if (/Linux/i.test(userAgent) && maxTouchPoints > 1) return "android";
	return "other";
};

export const currentDirectionsPlatform = (): DirectionsPlatform =>
	typeof navigator === "undefined"
		? "other"
		: detectDirectionsPlatform(
				navigator.userAgent ?? "",
				navigator.maxTouchPoints ?? 0,
			);

// encodeURIComponent leaves brackets alone, and a ")" in a name would end
// the geo: label early
const encodeGeoLabel = (label: string): string =>
	encodeURIComponent(label).replace(/\(/g, "%28").replace(/\)/g, "%29");

export const directionsLink = (
	place: DirectionsPlace,
	platform: DirectionsPlatform,
): { href: string; newTab: boolean } => {
	const { lat, lon, name } = place;
	switch (platform) {
		case "android": {
			const label = name ? `(${encodeGeoLabel(name)})` : "";
			return { href: `geo:0,0?q=${lat},${lon}${label}`, newTab: false };
		}
		case "ios":
		case "mac":
			return {
				href: `https://maps.apple.com/?daddr=${lat},${lon}`,
				newTab: platform === "mac",
			};
		case "other":
			return {
				href: `https://www.openstreetmap.org/directions?to=${lat},${lon}`,
				newTab: true,
			};
	}
};
