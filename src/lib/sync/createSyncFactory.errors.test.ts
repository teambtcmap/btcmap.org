import { writable } from "svelte/store";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SyncConfig } from "./createSyncFactory";

vi.mock("#lib/axios.js", () => ({ default: { get: vi.fn() } }));
vi.mock("#lib/sync/clearTables.js", () => ({ clearTables: vi.fn() }));
vi.mock("localforage", () => ({
	default: { getItem: vi.fn(), setItem: vi.fn() },
}));
// The pages start these syncs on mount, and nothing stops a sync from
// running while the app locale loads: the sync must not translate.
vi.mock("#lib/i18n/index.js", async () => {
	const { readable } = await import("svelte/store");
	const notReady = () => {
		throw new Error(
			"[svelte-i18n] Cannot format a message without first setting the initial locale.",
		);
	};
	return { _: readable(notReady), locale: readable(undefined) };
});

import localforage from "localforage";

import api from "#lib/axios.js";

import { createSyncFunction } from "./createSyncFactory";

type Row = { id: number; updated_at: string };

const ERRORS = {
	areas: {
		loadLocally: "errors.loadAreasLocally",
		sync: "errors.syncAreas",
		loadFromApi: "errors.loadAreasFromApi",
	},
	events: {
		loadLocally: "errors.loadEventsLocally",
		sync: "errors.syncEvents",
		loadFromApi: "errors.loadEventsFromApi",
	},
	users: {
		loadLocally: "errors.loadUsersLocally",
		sync: "errors.syncUsers",
		loadFromApi: "errors.loadUsersFromApi",
	},
} as const;

const NAMES = Object.keys(ERRORS) as (keyof typeof ERRORS)[];

// A sync of one kind, with its own stores, and every error it sets
const syncOf = (
	name: SyncConfig<Row>["name"],
	filterDeleted: SyncConfig<Row>["filterDeleted"] = () => true,
) => {
	const errorStore: SyncConfig<Row>["errorStore"] = writable("");
	const seen: string[] = [];
	errorStore.subscribe((error) => {
		if (error) seen.push(error);
	});
	const sync = createSyncFunction<Row>({
		name,
		storageKey: `${name}_test`,
		apiEndpoint: name,
		limit: 2,
		store: writable([]),
		errorStore,
		filterDeleted,
	});
	return { sync, seen };
};

const ROW: Row = { id: 1, updated_at: "2026-12-01T00:00:00.000Z" };

describe("createSyncFunction errors", () => {
	beforeEach(() => {
		vi.mocked(api.get).mockReset();
		vi.mocked(localforage.getItem).mockReset();
		vi.mocked(localforage.setItem).mockReset();
		vi.mocked(localforage.setItem).mockResolvedValue(undefined);
	});

	it.each(NAMES)(
		"names a failed first load of %s from the API",
		async (name) => {
			vi.mocked(localforage.getItem).mockResolvedValue(null);
			vi.mocked(api.get).mockRejectedValue(new Error("API down"));
			const { sync, seen } = syncOf(name);

			await sync();

			expect(seen).toEqual([ERRORS[name].loadFromApi]);
		},
	);

	it.each(NAMES)("names a failed local load of %s", async (name) => {
		vi.mocked(localforage.getItem).mockRejectedValue(new Error("blocked"));
		vi.mocked(api.get).mockResolvedValue({ data: [] });
		const { sync, seen } = syncOf(name);

		await sync();

		expect(seen).toEqual([ERRORS[name].loadLocally]);
	});

	it.each(NAMES)("names a failed sync of %s", async (name) => {
		vi.mocked(localforage.getItem).mockResolvedValue(null);
		vi.mocked(api.get).mockResolvedValue({ data: [ROW] });
		const { sync, seen } = syncOf(name, () => {
			throw new Error("bad row");
		});

		await sync();

		expect(seen).toEqual([ERRORS[name].sync]);
	});
});
