export type PostPlaceSubmissionArgs = {
	lat: number;
	lon: number;
	category: string;
	name: string;
	extra_fields: Record<string, unknown>;
};
