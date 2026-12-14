import { describe, it, vi } from "vitest";

import { trackEvent } from "./analytics";

vi.mock("$app/env", () => ({ dev: true }));

// Compile-time checks: `pnpm run check` / `typecheck` fail when a call marked
// as an expected error starts compiling. At runtime trackEvent is a dev no-op.
describe("trackEvent payload types", () => {
	it("binds each event to its own payload", () => {
		trackEvent("search_query");
		trackEvent("comment_add_click", { source: "map_drawer" });
		trackEvent("add_place_submit_success", { attributed: true });

		// @ts-expect-error an event without data takes none
		trackEvent("search_query", { q: "x" });
		// @ts-expect-error an event with data requires it
		trackEvent("comment_add_click");
		// @ts-expect-error a dimension outside its union
		trackEvent("comment_add_click", { source: "somewhere" });
		// @ts-expect-error a key the event doesn't carry
		trackEvent("note_open", { source: "map", extra: 1 });
	});

	it("takes only the boost durations the flow offers", () => {
		trackEvent("boost_invoice_click", { source: "area_card", months: 3 });

		// @ts-expect-error not a duration BoostContent offers
		trackEvent("boost_invoice_click", { source: "area_card", months: 6 });
		// @ts-expect-error the comment flow's sources don't include the area card
		trackEvent("comment_add_click", { source: "area_card" });
	});
});
