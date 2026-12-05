import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { savedAreaNames } from "#lib/countryNames.js";
import type { SavedArea } from "#lib/savedItems.js";

import { createSavedAreaNames } from "./countryNames.svelte";

vi.mock("#lib/countryNames.js", () => ({ savedAreaNames: vi.fn() }));

type Names = Awaited<ReturnType<typeof savedAreaNames>>;

const germany: SavedArea = {
	id: 1,
	name: "Germany",
	type: "country",
	url_alias: "de",
};
const community: SavedArea = {
	id: 2,
	name: "Bitcoin Bulgaria",
	type: "community",
	url_alias: "bitcoin-bulgaria",
};

// Every lookup the helper starts, answered when the test says so. Like the
// real one, a lookup never fails.
const lookups: {
	areas: SavedArea[];
	locale: string;
	answer: (names: Names) => Promise<void>;
}[] = [];

// Effects run once the microtasks are done. Not flushSync(): without the
// browser condition in vitest.config.ts, "svelte" is the server build, where
// it does nothing.
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

beforeEach(() => {
	lookups.length = 0;
	vi.mocked(savedAreaNames).mockImplementation(
		(areas, locale) =>
			new Promise((resolve) => {
				lookups.push({
					areas,
					locale,
					answer: (names) => {
						resolve(names);
						return flush();
					},
				});
			}),
	);
});

// The helper as a page sets it up, with the list and the language the test
// changes
async function setup() {
	let areas = $state.raw<SavedArea[]>([germany]);
	let locale = $state("de");
	let names: ReturnType<typeof createSavedAreaNames> | undefined;
	const destroy = $effect.root(() => {
		names = createSavedAreaNames(
			() => areas,
			() => locale,
		);
	});
	onTestFinished(destroy);
	await flush();
	if (!names) throw new Error("the helper was not set up");
	return {
		names,
		setAreas: (next: SavedArea[]) => {
			areas = next;
			return flush();
		},
		setLocale: (next: string) => {
			locale = next;
			return flush();
		},
	};
}

describe("createSavedAreaNames", () => {
	it("looks the names up for the list in the app language", async () => {
		const { names } = await setup();
		expect(lookups).toHaveLength(1);
		expect(lookups[0].areas).toEqual([germany]);
		expect(lookups[0].locale).toBe("de");
		expect(names.current.size).toBe(0);

		await lookups[0].answer(new Map([[1, "Deutschland"]]));
		expect(names.current.get(1)).toBe("Deutschland");
	});

	it("keeps the old names on a language switch until the new ones are in", async () => {
		const { names, setLocale } = await setup();
		await lookups[0].answer(new Map([[1, "Deutschland"]]));

		await setLocale("fr");
		expect(lookups).toHaveLength(2);
		expect(lookups[1].locale).toBe("fr");
		expect(names.current.get(1)).toBe("Deutschland");

		await lookups[1].answer(new Map([[1, "Allemagne"]]));
		expect(names.current.get(1)).toBe("Allemagne");
	});

	it("looks the names up again when the list changes", async () => {
		const { names, setAreas } = await setup();
		await lookups[0].answer(new Map([[1, "Deutschland"]]));

		await setAreas([germany, community]);
		expect(lookups).toHaveLength(2);
		expect(lookups[1].areas).toEqual([germany, community]);
		expect(lookups[1].locale).toBe("de");

		await lookups[1].answer(
			new Map([
				[1, "Deutschland"],
				[2, "Bitcoin Bulgaria"],
			]),
		);
		expect(names.current.get(2)).toBe("Bitcoin Bulgaria");
	});

	// German loads slower than French here: its late answer must not undo
	// the switch
	it("drops the answer of a lookup a newer one has replaced", async () => {
		const { names, setLocale } = await setup();
		await setLocale("fr");
		await lookups[1].answer(new Map([[1, "Allemagne"]]));

		await lookups[0].answer(new Map([[1, "Deutschland"]]));
		expect(names.current.get(1)).toBe("Allemagne");
	});
});
