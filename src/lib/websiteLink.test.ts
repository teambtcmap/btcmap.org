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

	it("is null for a scheme that isn't a website, even one with a host", () => {
		expect(websiteLink("mailto:shop@example.com")).toBeNull();
		expect(websiteLink("mailto://example.com")).toBeNull();
	});
});

describe("splitHost", () => {
	it("keeps a two-label domain whole", () => {
		expect(splitHost("square.site")).toEqual({
			prefix: "",
			domain: "square.site",
		});
	});

	it("keeps the real domain when its front looks like another site", () => {
		expect(splitHost("btcmap.org.login-check.xyz")).toEqual({
			prefix: "btcmap.org.",
			domain: "login-check.xyz",
		});
	});

	it("keeps the real domain when the host ends in a dot", () => {
		expect(splitHost("btcmap.org.evil.com.")).toEqual({
			prefix: "btcmap.org.",
			domain: "evil.com.",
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
		expect(splitHost("space.icuk.cz")).toEqual({
			prefix: "space.",
			domain: "icuk.cz",
		});
	});

	it("never splits an IPv4 address", () => {
		expect(splitHost("46.101.179.174")).toEqual({
			prefix: "",
			domain: "46.101.179.174",
		});
	});
});
