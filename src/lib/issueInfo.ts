import type { IssueIcon } from "#lib/types.js";

import type { PlaceIssue } from "$types/btcmap-api/PlaceIssue";

type IssueInfo = {
	icon: IssueIcon;
	textKey?: string;
	helpLink?: string;
};

const VERIFYING = "https://wiki.btcmap.org/Verifying-Existing-Merchants";
const TAGGING = "https://wiki.btcmap.org/Tagging-Merchants#tagging-guidance";

// The issue codes served by /v4/places/{id}/issues and /v4/place-issues. The
// tag codes carry the tag after a colon (invalid_tag_value:survey:date).
const ISSUES: Record<string, IssueInfo> = {
	missing_icon: {
		icon: "fa-icons",
		textKey: "maintain.issueMissingIcon",
	},
	not_verified: {
		icon: "fa-clipboard-question",
		textKey: "maintain.issueNotVerified",
		helpLink: VERIFYING,
	},
	outdated: {
		icon: "fa-hourglass-end",
		textKey: "maintain.issueOutdated",
		helpLink: VERIFYING,
	},
	outdated_soon: {
		icon: "fa-hourglass-half",
		textKey: "maintain.issueOutdatedSoon",
		helpLink: VERIFYING,
	},
	invalid_tag_value: {
		icon: "fa-calendar-days",
		textKey: "maintain.issueInvalidTagValue",
		helpLink: TAGGING,
	},
	misspelled_tag_name: {
		icon: "fa-spell-check",
		textKey: "maintain.issueMisspelledTagName",
		helpLink: TAGGING,
	},
};

const UNKNOWN: IssueInfo = { icon: "fa-list-check" };

export const issueInfo = (code: string): IssueInfo =>
	ISSUES[code.split(":")[0]] ?? UNKNOWN;

// Pass $_ as t, in the markup or a $derived, so the text follows a language
// switch. A code without a text is shown as it is.
export const issueText = (
	code: string,
	t: (key: string, options: { values: { code: string } }) => string,
): string => {
	const { textKey } = issueInfo(code);
	return textKey ? t(textKey, { values: { code } }) : code;
};

// Most severe first, as /v4/place-issues sorts them
export const bySeverity = (
	a: Pick<PlaceIssue, "severity">,
	b: Pick<PlaceIssue, "severity">,
): number => b.severity - a.severity;
