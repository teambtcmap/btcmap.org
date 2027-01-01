import { describe, expect, it } from "vitest";

import en from "#lib/i18n/locales/en.json";
import { bySeverity, issueInfo, issueText } from "#lib/issueInfo.js";

const VERIFYING = "https://wiki.btcmap.org/Verifying-Existing-Merchants";
const TAGGING = "https://wiki.btcmap.org/Tagging-Merchants#tagging-guidance";

// The English texts, with the values filled in as svelte-i18n does
const t = (key: string, { values }: { values: { code: string } }): string => {
	const [section, name] = key.split(".");
	const texts = (en as Record<string, unknown>)[section] as Record<
		string,
		string
	>;
	return texts[name].replace("{code}", values.code);
};

describe("issueInfo", () => {
	it.each([
		["missing_icon", "fa-icons", undefined],
		["not_verified", "fa-clipboard-question", VERIFYING],
		["outdated", "fa-hourglass-end", VERIFYING],
		["outdated_soon", "fa-hourglass-half", VERIFYING],
		["invalid_tag_value:survey:date", "fa-calendar-days", TAGGING],
		["misspelled_tag_name:payment:lighting", "fa-spell-check", TAGGING],
		["something_new", "fa-list-check", undefined],
	])("gives the icon and help link of %s", (code, icon, helpLink) => {
		expect(issueInfo(code).icon).toBe(icon);
		expect(issueInfo(code).helpLink).toBe(helpLink);
	});
});

describe("issueText", () => {
	it.each([
		["missing_icon", en.maintain.issueMissingIcon],
		["not_verified", en.maintain.issueNotVerified],
		["outdated", en.maintain.issueOutdated],
		["outdated_soon", en.maintain.issueOutdatedSoon],
	])("translates %s", (code, text) => {
		expect(issueText(code, t)).toBe(text);
	});

	it.each([
		"invalid_tag_value:survey:date",
		"misspelled_tag_name:payment:lighting",
	])("keeps the tag in the text of %s", (code) => {
		expect(issueText(code, t)).toContain(code);
		expect(issueText(code, t)).not.toBe(code);
	});

	it("shows an unknown code as it is", () => {
		expect(issueText("something_new", t)).toBe("something_new");
	});
});

describe("bySeverity", () => {
	it("puts the most severe issue first", () => {
		const issues = [{ severity: 200 }, { severity: 600 }, { severity: 400 }];
		expect(issues.sort(bySeverity).map((issue) => issue.severity)).toEqual([
			600, 400, 200,
		]);
	});
});
