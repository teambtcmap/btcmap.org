import { afterEach, describe, expect, it, vi } from "vitest";

import {
	currentDirectionsPlatform,
	detectDirectionsPlatform,
	directionsLink,
} from "./directions";

describe("detectDirectionsPlatform", () => {
	const IPHONE =
		"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
	// Safari on a Mac, and on an iPad, which asks for desktop sites
	const MAC_SAFARI =
		"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15";

	it.each([
		[
			"Chrome on Android",
			"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
			5,
			"android",
		],
		[
			"Firefox on Android",
			"Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
			5,
			"android",
		],
		["Safari on iPhone", IPHONE, 5, "ios"],
		[
			"Chrome on iPhone",
			"Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
			5,
			"ios",
		],
		["Safari on iPad", MAC_SAFARI, 5, "ios"],
		["Safari on Mac", MAC_SAFARI, 0, "mac"],
		[
			"Chrome on Mac",
			"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
			0,
			"mac",
		],
		[
			"Chrome on Windows",
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
			0,
			"other",
		],
		[
			"Chrome on a Windows touchscreen",
			"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
			10,
			"other",
		],
		// Chrome on a large Android tablet asks for desktop sites by default
		// and drops "Android" from its user agent
		[
			"Chrome on an Android tablet in desktop mode",
			"Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
			5,
			"android",
		],
		[
			"Chrome on a ChromeOS touchscreen",
			"Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
			10,
			"other",
		],
		[
			"Firefox on Linux",
			"Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
			0,
			"other",
		],
		["no user agent", "", 0, "other"],
	])("reads %s", (_label, userAgent, maxTouchPoints, want) => {
		expect(detectDirectionsPlatform(userAgent, maxTouchPoints)).toBe(want);
	});
});

describe("currentDirectionsPlatform", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("reads this browser's user agent and touch points", () => {
		vi.stubGlobal("navigator", {
			userAgent:
				"Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
			maxTouchPoints: 5,
		});
		expect(currentDirectionsPlatform()).toBe("ios");
	});

	it("falls back to the web link without a browser", () => {
		vi.stubGlobal("navigator", undefined);
		expect(currentDirectionsPlatform()).toBe("other");
	});
});

describe("directionsLink", () => {
	const place = { lat: 47.3769, lon: 8.5417, name: "Café Grüezi" };

	it("hands Android a geo: link with a labelled pin, for the system's app picker", () => {
		expect(directionsLink(place, "android")).toEqual({
			href: "geo:0,0?q=47.3769,8.5417(Caf%C3%A9%20Gr%C3%BCezi)",
			newTab: false,
		});
	});

	it("encodes brackets in the label, which would end it early", () => {
		expect(
			directionsLink({ ...place, name: "Pizza (Downtown)" }, "android").href,
		).toBe("geo:0,0?q=47.3769,8.5417(Pizza%20%28Downtown%29)");
	});

	it("leaves the label out when the place has no name", () => {
		expect(directionsLink({ lat: 47.3769, lon: 8.5417 }, "android").href).toBe(
			"geo:0,0?q=47.3769,8.5417",
		);
	});

	it("hands iPhones and iPads directions in Apple Maps, which the system opens in the app", () => {
		expect(directionsLink(place, "ios")).toEqual({
			href: "https://maps.apple.com/?daddr=47.3769,8.5417",
			newTab: false,
		});
	});

	it("opens Apple Maps directions in a new tab on a Mac, where other browsers show the web version", () => {
		expect(directionsLink(place, "mac")).toEqual({
			href: "https://maps.apple.com/?daddr=47.3769,8.5417",
			newTab: true,
		});
	});

	it("opens OpenStreetMap directions in a new tab everywhere else", () => {
		expect(directionsLink(place, "other")).toEqual({
			href: "https://www.openstreetmap.org/directions?to=47.3769,8.5417",
			newTab: true,
		});
	});
});
