import { Gender, RoomType } from "../../../generated/prisma/enums";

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