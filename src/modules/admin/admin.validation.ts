import { z } from "zod";
import { ListingStatus, UserStatus } from "../../../generated/prisma/enums";

const verifyUserIdentityZodSchema = z.object({
	isIdentityVerified: z.boolean({
		error: "isIdentityVerified must be a boolean (true or false)",
	}),
});

const updateUserStatusZodSchema = z.object({
	status: z.nativeEnum(UserStatus, {
		error: "Status must be a valid UserStatus value",
	}),
});

const verifyListingStatusZodSchema = z.object({
	status: z.enum([ListingStatus.AVAILABLE, ListingStatus.BLOCKED], {
		error: "Status must be either AVAILABLE or BLOCKED",
	}),
});

export const adminValidation = {
	verifyUserIdentityZodSchema,
	updateUserStatusZodSchema,
	verifyListingStatusZodSchema,
};
