import type { AreaReportTags } from "./AreaReportTags";

export type AreaReport = {
	id: number;
	date: string;
	tags: AreaReportTags;
	created_at: string;
	updated_at: string;
};
