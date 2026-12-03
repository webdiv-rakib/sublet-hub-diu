import type {
	ApplicationStatus,
	Gender,
	ListingStatus,
	RoomType,
} from "../../../generated/prisma/enums";

export interface ICreateListingPayload {
	title: string;
	description: string;
	location: string;
	city: string;
	rentAmount: number;
	depositAmount: number;
	roomType: RoomType;
	preferredGender?: Gender;
	amenities: string[];
	availableFrom: string;
}

export interface IGetMyListingsQuery {
	searchTerm?: string;
	status?: ListingStatus;
	roomType?: RoomType;
	city?: string;
	page?: string;
	limit?: string;
	sortBy?: string;
	sortOrder?: "asc" | "desc";
}

export interface IUpdateListingPayload {
	title?: string;
	description?: string;
	location?: string;
	city?: string;
	rentAmount?: number;
	depositAmount?: number;
	roomType?: RoomType;
	preferredGender?: Gender | null;
	amenities?: string[];
	availableFrom?: string;
}

export interface IUpdateListingImagesPayload {
	removeImages?: string[];
}

export interface IUpdateListingStatusPayload {
	status: ListingStatus;
}

export interface IGetReceivedApplicationsQuery {
	searchTerm?: string;
	status?: ApplicationStatus;
	listingId?: string;
	page?: string;
	limit?: string;
	sortBy?: string;
	sortOrder?: "asc" | "desc";
}

export interface IUpdateApplicationStatusPayload {
	status: ApplicationStatus;
}
