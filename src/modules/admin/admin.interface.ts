import type {
	ListingStatus,
	Role,
	UserStatus,
} from "../../../generated/prisma/enums";

export interface IVerifyUserIdentityPayload {
	isIdentityVerified: boolean;
}

export interface IUpdateUserStatusPayload {
	status: UserStatus;
}

export interface IGetAllUsersQuery {
	searchTerm?: string;
	role?: Role;
	status?: UserStatus;
	isIdentityVerified?: string;
	page?: string;
	limit?: string;
	sortBy?: string;
	sortOrder?: "asc" | "desc";
}

export interface IVerifyListingStatusPayload {
	status: ListingStatus;
}
