import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import { getCountryName, savedAreaNames } from "#lib/countryNames.js";
import type { SavedArea } from "#lib/savedItems.js";

import { createCountryName, createSavedAreaNames } from "./countryNames.svelte";

vi.mock("#lib/countryNames.js", () => ({
	getCountryName: vi.fn(),
	savedAreaNames: vi.fn(),
}));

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
const nameLookups: {
	code: string;
	locale: string;
	fallback: string;
	answer: (name: string) => Promise<void>;
}[] = [];

// Effects run once the microtasks are done. Not flushSync(): without the
// browser condition in vitest.config.ts, "svelte" is the server build, where
// it does nothing.
const flush = () => new Promise<void>((resolve) => setTimeout(resolve));

beforeEach(() => {
	lookups.length = 0;
	nameLookups.length = 0;
	vi.mocked(getCountryName).mockImplementation(
		(code, locale, fallback) =>
			new Promise((resolve) => {
				nameLookups.push({
					code,
					locale,
					fallback,
					answer: (name) => {
						resolve(name);
						return flush();
					},
				});
			}),
	);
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

// The helper as a component sets it up, with the country and the language
// the test changes
async function setupName(firstOsmName = "Germany") {
	let code = $state("de");
	let osmName = $state(firstOsmName);
	let locale = $state("de");
	let name: ReturnType<typeof createCountryName> | undefined;
	const destroy = $effect.root(() => {
		name = createCountryName({
			code: () => code,
			osmName: () => osmName,
			locale: () => locale,
		});
	});
	onTestFinished(destroy);
	await flush();
	if (!name) throw new Error("the helper was not set up");
	return {
		name,
		setCountry: (nextCode: string, nextOsmName: string) => {
			code = nextCode;
			osmName = nextOsmName;
			return flush();
		},
		setLocale: (next: string) => {
			locale = next;
			return flush();
		},
	};
}

describe("createCountryName", () => {
	it("shows the OSM name until the name in the app language is in", async () => {
		const { name } = await setupName();
		expect(nameLookups).toHaveLength(1);
		expect(nameLookups[0]).toMatchObject({
			code: "de",
			locale: "de",
			fallback: "Germany",
		});
		expect(name.current).toBe("Germany");

		await nameLookups[0].answer("Deutschland");
		expect(name.current).toBe("Deutschland");
	});

	it("keeps the old name on a language switch until the new one is in", async () => {
		const { name, setLocale } = await setupName();
		await nameLookups[0].answer("Deutschland");

		await setLocale("fr");
		expect(nameLookups).toHaveLength(2);
		expect(nameLookups[1].locale).toBe("fr");
		expect(name.current).toBe("Deutschland");

		await nameLookups[1].answer("Allemagne");
		expect(name.current).toBe("Allemagne");
	});

	it("starts a new country from its OSM name, not the name of the one before", async () => {
		const { name, setCountry } = await setupName();
		await nameLookups[0].answer("Deutschland");

		await setCountry("at", "Austria");
		expect(nameLookups).toHaveLength(2);
		expect(nameLookups[1]).toMatchObject({
			code: "at",
			locale: "de",
			fallback: "Austria",
		});
		expect(name.current).toBe("Austria");

		await nameLookups[1].answer("Österreich");
		expect(name.current).toBe("Österreich");
	});

	// The leaderboard names a country without an OSM name "Unknown": two of
	// them differ only in their code
	it("looks the name up again for a new country with the same OSM name", async () => {
		const { name, setCountry } = await setupName("Unknown");
		await nameLookups[0].answer("Deutschland");

		await setCountry("at", "Unknown");
		expect(nameLookups).toHaveLength(2);
		expect(nameLookups[1].code).toBe("at");
		expect(name.current).toBe("Unknown");

		await nameLookups[1].answer("Österreich");
		expect(name.current).toBe("Österreich");
	});

	// German loads slower than French here: its late answer must not undo
	// the switch
	it("drops the answer of a lookup a newer one has replaced", async () => {
		const { name, setLocale } = await setupName();
		await setLocale("fr");
		await nameLookups[1].answer("Allemagne");

		await nameLookups[0].answer("Deutschland");
		expect(name.current).toBe("Allemagne");
	});
});
