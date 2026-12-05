import { Gender, RoomType } from "../../../generated/prisma/enums";

export interface IGetPublicListingsQuery {
    searchTerm?: string;
    city?: string;
    roomType?: RoomType;
    preferredGender?: Gender;
    minRent?: string;
    maxRent?: string;
    availableFrom?: string;
    page?: string;
    limit?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
}