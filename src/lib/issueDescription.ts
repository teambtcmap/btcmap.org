type IssueDescriptionKey =
	| "maintain.issueMissingIcon"
	| "maintain.issueNotVerified"
	| "maintain.issueOutdated"
	| "maintain.issueOutdatedSoon"
	| "maintain.issueInvalidTagValue"
	| "maintain.issueMisspelledTagName";

export type IssueDescription = {
	key: IssueDescriptionKey;
	values?: { code: string };
};

// Maps the issue codes served by /v4/places/{id}/issues (and
// /v4/place-issues) to the maintain.* i18n keys. Unknown codes fall back to
// rendering the raw code.
export function issueDescription(code: string): IssueDescription | null {
	if (code === "missing_icon") {
		return { key: "maintain.issueMissingIcon" };
	}
	if (code === "not_verified") {
		return { key: "maintain.issueNotVerified" };
	}
	if (code === "outdated" || code === "out_of_date") {
		return { key: "maintain.issueOutdated" };
	}
	if (code === "outdated_soon" || code === "out_of_date_soon") {
		return { key: "maintain.issueOutdatedSoon" };
	}
	if (code.startsWith("invalid_tag_value")) {
		return { key: "maintain.issueInvalidTagValue", values: { code } };
	}
	if (code.startsWith("misspelled_tag_name")) {
		return { key: "maintain.issueMisspelledTagName", values: { code } };
	}
	return null;
}
