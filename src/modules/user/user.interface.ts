import { Gender } from "../../../generated/prisma/enums";

export interface IUpdateProfilePayload {
    name?: string;
    phoneNumber?: string;
    bio?: string;
    gender?: Gender;
    dateOfBirth?: string;
    address?: string;
    occupation?: string;
    nidOrPassportNumber?: string;
    emergencyContact?: string;
}