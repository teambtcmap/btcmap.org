import { describe, expect, it } from "vitest";

import { splitHost, websiteLink } from "./websiteLink";

describe("websiteLink", () => {
	it("is null without a website", () => {
		expect(websiteLink(undefined)).toBeNull();
		expect(websiteLink("")).toBeNull();
	});

	it("links a bare domain over https and names it", () => {
		expect(websiteLink("tcs.de")).toEqual({
			href: "https://tcs.de",
			host: "tcs.de",
		});
	});

	it("keeps the link whole and names only the host, without www.", () => {
		expect(websiteLink("http://www.example.com/en/shop?ref=osm")).toEqual({
			href: "http://www.example.com/en/shop?ref=osm",
			host: "example.com",
		});
	});

	it("is null for a scheme that isn't a website", () => {
		expect(websiteLink("mailto:shop@example.com")).toBeNull();
		expect(websiteLink("tel:+4912345")).toBeNull();
		expect(websiteLink("javascript:alert(1)")).toBeNull();
	});

	it("is null for a value that doesn't parse", () => {
		expect(websiteLink("https://")).toBeNull();
	});
});

describe("splitHost", () => {
	it("keeps a two-label domain whole", () => {
		expect(splitHost("square.site")).toEqual({
			prefix: "",
			domain: "square.site",
		});
	});

	it("splits off what comes before the site's own domain", () => {
		expect(splitHost("doctor-apple-phone-repair.wheree.com")).toEqual({
			prefix: "doctor-apple-phone-repair.",
			domain: "wheree.com",
		});
	});

	it("keeps the real domain when its front looks like another site", () => {
		expect(splitHost("btcmap.org.login-check.xyz")).toEqual({
			prefix: "btcmap.org.",
			domain: "login-check.xyz",
		});
	});

	it("keeps three labels for a country ending after a short label", () => {
		expect(splitHost("shop.example.co.uk")).toEqual({
			prefix: "shop.",
			domain: "example.co.uk",
		});
		expect(splitHost("loja.exemplo.com.br")).toEqual({
			prefix: "loja.",
			domain: "exemplo.com.br",
		});
	});

	it("keeps two labels when the label before a country ending is longer", () => {
		expect(splitHost("app.pouch.ph")).toEqual({
			prefix: "app.",
			domain: "pouch.ph",
		});
	});

	it("never splits an IP address", () => {
		expect(splitHost("46.101.179.174")).toEqual({
			prefix: "",
			domain: "46.101.179.174",
		});
		expect(splitHost("[2001:db8::1]")).toEqual({
			prefix: "",
			domain: "[2001:db8::1]",
		});
	});

	it("keeps a single label whole", () => {
		expect(splitHost("localhost")).toEqual({
			prefix: "",
			domain: "localhost",
		});
	});
});
