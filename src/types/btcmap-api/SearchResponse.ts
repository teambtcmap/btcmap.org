import type { PaginationInfo } from "./PaginationInfo";
import type { SearchResult } from "./SearchResult";

export type SearchResponse = {
	results: Array<SearchResult>;
	total_count: number;
	has_more: boolean;
	query: string;
	pagination: PaginationInfo;
};
