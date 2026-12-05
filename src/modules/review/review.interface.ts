export interface ICreateReviewPayload {
	listingId: string;
	rating: number;
	comment: string;
}

export interface IUpdateReviewPayload {
	rating?: number;
	comment?: string;
}

export interface IGetListingReviewsQuery {
	page?: string;
	limit?: string;
	sortBy?: string;
	sortOrder?: "asc" | "desc";
}
