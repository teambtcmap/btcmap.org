import type { SearchedArea } from "./SearchedArea";
import type { SearchedEvent } from "./SearchedEvent";
import type { SearchedPlace } from "./SearchedPlace";

export type SearchResult =
	| ({ type: "area" } & SearchedArea)
	| ({ type: "place" } & SearchedPlace)
	| ({ type: "event" } & SearchedEvent);
