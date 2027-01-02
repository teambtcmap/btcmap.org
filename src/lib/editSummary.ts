import type { MerchantActivityEvent } from "#lib/types.js";

export type EditSummary = {
	edits: number;
	people: number;
	lastEditor:
		| {
				id: NonNullable<MerchantActivityEvent["user_id"]>;
				name: NonNullable<MerchantActivityEvent["user_name"]>;
		  }
		| undefined;
};

// "Last edit by Comino · 22 edits by 12 people" on the place page, from the
// activity list the page already loads. The last editor is who touched the
// place most recently, not necessarily who verified it: the API records no
// verifier.
export const summarizeEdits = (
	events: MerchantActivityEvent[],
): EditSummary | null => {
	if (!events.length) return null;
	const people = new Set<number>();
	let newest: MerchantActivityEvent | undefined;
	let newestAt = Number.NEGATIVE_INFINITY;
	for (const e of events) {
		if (e.user_id !== undefined) people.add(e.user_id);
		const at = Date.parse(e.created_at);
		if (!Number.isNaN(at) && at > newestAt) {
			newestAt = at;
			newest = e;
		}
	}
	const lastEditor =
		newest?.user_id !== undefined && newest.user_name
			? { id: newest.user_id, name: newest.user_name }
			: undefined;
	return { edits: events.length, people: people.size, lastEditor };
};
