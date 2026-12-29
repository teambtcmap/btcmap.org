import { beforeEach, describe, expect, it, vi } from "vitest";

import { locale } from "#lib/i18n/index.js";
import { errToast } from "#lib/utils.js";

import { syncErrorToast } from "./syncErrorToast";

vi.mock("#lib/utils.js", () => ({ errToast: vi.fn() }));

describe("syncErrorToast", () => {
	beforeEach(() => {
		vi.mocked(errToast).mockReset();
	});

	it("toasts the message of the key, not the key", async () => {
		await locale.set("en");

		syncErrorToast("errors.syncAreas");

		expect(errToast).toHaveBeenCalledExactlyOnceWith(
			"Could not sync areas, please try again or contact BTC Map.",
		);
	});

	it("toasts in the language set when it toasts", async () => {
		await locale.set("nl");
		syncErrorToast("errors.loadError");
		await locale.set("it");
		syncErrorToast("errors.loadError");

		expect(vi.mocked(errToast).mock.calls).toEqual([
			[
				"Kan locaties niet laden vanaf statische CDN, probeer het opnieuw of neem contact op met BTC Map.",
			],
			[
				"Impossibile caricare i posti dal CDN statico, riprova o contatta BTC Map.",
			],
		]);
	});
});
