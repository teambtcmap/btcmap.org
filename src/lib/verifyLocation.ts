import type { VerifyInput } from "#lib/verifyValidation.js";

import { resolve } from "$app/paths";

// The answer to the drawer's "still accepts bitcoin?" ask on a place not
// verified in a year (#1620), carried to /verify-location as `?answer=`
// so the report starts from it.
export type VerifyAnswer = "yes" | "no";

// The /verify-location link for a place: its load reads `?id=`, a numeric
// or OSM-style (type:id) place id. Kept out of verification.ts so the
// modules importing that don't pull in $app/paths.
export const verifyLocationHref = (id: string, answer?: VerifyAnswer): string =>
	`${resolve("/verify-location")}?id=${encodeURIComponent(id)}${answer ? `&answer=${answer}` : ""}`;

// Anything but the two answers, hand-edited links included, is no answer.
export const parseVerifyAnswer = (
	value: string | null,
): VerifyAnswer | undefined =>
	value === "yes" || value === "no" ? value : undefined;

// Yes ticks "the information is correct"; no starts the changes with the
// answer, in words the reporter can still edit or add to.
export const verifyPrefill = (
	answer: VerifyAnswer | undefined,
	noLongerAccepts: string,
): Partial<Pick<VerifyInput, "accurate" | "changes">> => {
	if (answer === "yes") return { accurate: true };
	if (answer === "no") return { changes: noLongerAccepts };
	return {};
};
