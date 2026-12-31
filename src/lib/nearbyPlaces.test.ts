import { describe, expect, it } from "vitest";

import { NEARBY_RADIUS_KM, nearbyPlaces } from "#lib/nearbyPlaces.js";

import type { SearchedPlace } from "$types/btcmap-api/SearchedPlace";

// Alua, Dresden
const ORIGIN = { id: 5078, lat: 51.0548651, lon: 13.7272247 };

// A row about `km` kilometres north of the origin (1° of latitude ≈ 111.2 km)
const row = (
	id: number,
	km: number,
	extra: Partial<SearchedPlace> = {},
): SearchedPlace => ({
	id,
	lat: ORIGIN.lat + km / 111.195,
	lon: ORIGIN.lon,
	icon: "restaurant",
	name: `Place ${id}`,
	created_at: "2024-01-01T00:00:00Z",
	updated_at: "2026-01-01T00:00:00Z",
	verified_at: null,
	...extra,
});

describe("nearbyPlaces", () => {
	it("keeps the five nearest, nearest first", () => {
		const rows = [3, 0.4, 2, 0.9, 4, 1.5, 0.1].map((km, i) => row(100 + i, km));
		expect(nearbyPlaces(ORIGIN, rows).map((place) => place.id)).toEqual([
			106, 101, 103, 105, 102,
		]);
	});

	it("gives each place its distance in kilometres", () => {
		const [place] = nearbyPlaces(ORIGIN, [row(101, 0.4)]);
		expect(place.distanceKm).toBeCloseTo(0.4, 2);
	});

	it("carries the place's first photo, when it has one", () => {
		const [withPhoto, withoutPhoto] = nearbyPlaces(ORIGIN, [
			row(101, 0.4, { photo_id: 77 }),
			row(102, 0.9),
		]);
		expect(withPhoto.photoId).toBe(77);
		expect(withoutPhoto.photoId).toBeUndefined();
	});

	it("leaves out the place itself", () => {
		expect(
			nearbyPlaces(ORIGIN, [row(5078, 0), row(101, 1)]).map(
				(place) => place.id,
			),
		).toEqual([101]);
	});

	it("leaves out a row the search's box holds but the circle doesn't", () => {
		// The search answers with a square around the place: its corners lie
		// beyond the radius
		const corner = {
			...row(101, 0),
			lat: ORIGIN.lat + (NEARBY_RADIUS_KM * 0.9) / 111.195,
			lon:
				ORIGIN.lon +
				(NEARBY_RADIUS_KM * 0.9) /
					(111.195 * Math.cos((ORIGIN.lat * Math.PI) / 180)),
		};
		expect(nearbyPlaces(ORIGIN, [corner])).toEqual([]);
	});

	it("leaves out rows without a name or usable coordinates", () => {
		expect(
			nearbyPlaces(ORIGIN, [
				row(101, 1, { name: "" }),
				row(102, 1, { name: "  " }),
				row(103, 1, { lat: Number.NaN }),
			]),
		).toEqual([]);
	});

	it("keeps what a row in the list shows", () => {
		expect(
			nearbyPlaces(ORIGIN, [
				row(101, 1, {
					name: "LaVie Coffee & Gourmet",
					localized_name: { de: "LaVie Kaffee" },
					icon: "local_cafe",
					address: "11 Wallstraße Dresden 01067",
					opening_hours: "Mo-Th 11:00-20:00",
					phone: "+49 351 850 90 267",
				}),
			]),
		).toEqual([
			{
				id: 101,
				name: "LaVie Coffee & Gourmet",
				localizedName: { de: "LaVie Kaffee" },
				icon: "local_cafe",
				address: "11 Wallstraße Dresden 01067",
				openingHours: "Mo-Th 11:00-20:00",
				lat: ORIGIN.lat + 1 / 111.195,
				lon: ORIGIN.lon,
				distanceKm: expect.closeTo(1, 2),
			},
		]);
	});

	it("has nothing for a place alone in its area", () => {
		expect(nearbyPlaces(ORIGIN, [])).toEqual([]);
	});
});
