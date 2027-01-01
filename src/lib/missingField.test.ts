import { describe, expect, it } from "vitest";

import { missingFieldAsks } from "#lib/missingField.js";
import type { Place } from "#lib/types.js";

const loaded = { loading: false, failed: false };
const editUrl = "https://www.openstreetmap.org/edit?node=1";

// A place with neither hours nor phone, and the API's editor link
const bare = { id: 1, osm_edit_url: editUrl } as Place;

describe("missingFieldAsks", () => {
	it("asks for missing hours and phone on a place whose details are in", () => {
		expect(missingFieldAsks(bare, loaded)).toEqual({
			hours: editUrl,
			phone: editUrl,
		});
	});

	it("doesn't ask for what the place has", () => {
		expect(
			missingFieldAsks(
				{ ...bare, opening_hours: "Mo-Fr 09:00-17:00", phone: "+49 1" },
				loaded,
			),
		).toEqual({});
	});

	it("counts the OSM contact tag as a phone", () => {
		expect(
			missingFieldAsks({ ...bare, "osm:contact:phone": "+49 1" }, loaded),
		).toEqual({ hours: editUrl });
	});

	it("waits for the details: a bulk-feed row has no hours or phone either", () => {
		expect(missingFieldAsks(bare, { loading: true, failed: false })).toEqual(
			{},
		);
	});

	// The map drawer keeps the bulk row when the details request fails
	it("doesn't ask when the details failed to load", () => {
		expect(missingFieldAsks(bare, { loading: false, failed: true })).toEqual(
			{},
		);
	});

	it("doesn't ask on a deleted place", () => {
		expect(
			missingFieldAsks({ ...bare, deleted_at: "2026-01-01" }, loaded),
		).toEqual({});
	});

	// osm_url is the OSM viewer, and a node URL built from BTC Map's id is no
	// OSM node: only the API's own editor link may be offered
	it("doesn't ask without the API's editor link", () => {
		expect(
			missingFieldAsks(
				{
					...bare,
					osm_edit_url: undefined,
					osm_url: "https://www.openstreetmap.org/node/1",
				},
				loaded,
			),
		).toEqual({});
	});
});
