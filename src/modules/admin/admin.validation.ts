import { z } from "zod";

const verifyUserIdentityZodSchema = z.object({
    isIdentityVerified: z.boolean({
        error: "isIdentityVerified must be a boolean (true or false)",
    }),
});

export const adminValidation = {
    verifyUserIdentityZodSchema,
};