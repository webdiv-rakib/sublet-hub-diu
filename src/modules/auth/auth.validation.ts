import { z } from "zod";
import { Gender } from "../../../generated/prisma/enums";

const registerUserZodSchema = z.object({
    name: z
        .string({
            error: "Name is required",
        })
        .trim()
        .min(2, "Name must be at least 2 characters long")
        .max(50, "Name cannot exceed 50 characters"),

    email: z
        .string({
            error: "Email is required",
        })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),

    password: z
        .string({
            error: "Password is required",
        })
        .min(6, "Password must be at least 6 characters long")
        .max(32, "Password cannot exceed 32 characters"),

    role: z
        .enum(["TENANT", "LANDLORD"], {
            error: "Role must be either TENANT or LANDLORD",
        })
        .optional()
        .default("TENANT"),

    phoneNumber: z
        .string()
        .trim()
        .min(11, "Phone number must be at least 11 digits")
        .max(15, "Phone number cannot exceed 15 digits")
        .optional(),

    gender: z
        .enum([Gender.MALE, Gender.FEMALE, Gender.OTHER], {
            error: "Gender must be MALE, FEMALE, or OTHER",
        })
        .optional(),

    occupation: z
        .string()
        .trim()
        .max(100, "Occupation cannot exceed 100 characters")
        .optional(),
});

const loginUserZodSchema = z.object({
    email: z
        .string({
            error: "Email is required",
        })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),

    password: z
        .string({
            error: "Password is required",
        })
        .min(1, "Password cannot be empty"),
});

const googleLoginZodSchema = z.object({
    idToken: z
        .string({
            error: "Google ID token is required",
        })
        .min(1, "Google ID token cannot be empty"),
});

const forgotPasswordZodSchema = z.object({
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),
});

const resetPasswordZodSchema = z.object({
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),
    otp: z
        .string({ error: "OTP is required" })
        .trim()
        .length(6, "OTP must be exactly 6 digits"),
    newPassword: z
        .string({ error: "New password is required" })
        .min(6, "Password must be at least 6 characters long")
        .max(32, "Password cannot exceed 32 characters"),
});

const verifyEmailZodSchema = z.object({
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),
    otp: z
        .string({ error: "OTP is required" })
        .trim()
        .length(6, "OTP must be exactly 6 digits"),
});

const resendVerificationZodSchema = z.object({
    email: z
        .string({ error: "Email is required" })
        .trim()
        .toLowerCase()
        .email("Invalid email format"),
});

export const authValidation = {
    registerUserZodSchema,
    loginUserZodSchema,
    googleLoginZodSchema,
    forgotPasswordZodSchema,
    resetPasswordZodSchema,
    verifyEmailZodSchema,
    resendVerificationZodSchema
};