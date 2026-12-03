import { z } from "zod";
import { UserStatus } from "../../../generated/prisma/enums";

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

export const adminValidation = {
    verifyUserIdentityZodSchema,
    updateUserStatusZodSchema
};