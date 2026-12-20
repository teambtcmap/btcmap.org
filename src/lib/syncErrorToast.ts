import { get } from "svelte/store";

import { _ } from "#lib/i18n/index.js";
import type { SyncErrorKey } from "#lib/store.js";
import { errToast } from "#lib/utils.js";

// Toasts a sync error in the app language. The sync stores hold the i18n
// key: a sync can run before the first locale has loaded, and a page only
// renders once it has. get(_), not $_, so a language switch does not toast
// the same error again.
export const syncErrorToast = (key: SyncErrorKey) => errToast(get(_)(key));
