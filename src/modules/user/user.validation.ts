import { z } from "zod";
import { Gender } from "../../../generated/prisma/enums";

// Matches 10, 13, or 17-digit BD NID OR 6-12 character alphanumeric Passport
const nidOrPassportRegex = /^(?:\d{10}|\d{13}|\d{17}|[A-Za-z0-9]{6,12})$/;

const updateMyProfileZodSchema = z
    .object({
        name: z
            .string()
            .trim()
            .min(2, "Name must be at least 2 characters long")
            .max(60, "Name cannot exceed 60 characters")
            .optional(),
        phoneNumber: z
            .string()
            .trim()
            .min(7, "Phone number must be at least 7 digits")
            .max(20, "Phone number cannot exceed 20 digits")
            .optional(),
        bio: z
            .string()
            .trim()
            .max(500, "Bio cannot exceed 500 characters")
            .optional(),
        gender: z.nativeEnum(Gender, { error: "Invalid gender value" }).optional(),
        dateOfBirth: z
            .string()
            .trim()
            .refine((val) => !Number.isNaN(Date.parse(val)), {
                message: "Invalid date format (use YYYY-MM-DD)",
            })
            .optional(),
        address: z
            .string()
            .trim()
            .max(255, "Address cannot exceed 255 characters")
            .optional(),
        occupation: z
            .string()
            .trim()
            .max(100, "Occupation cannot exceed 100 characters")
            .optional(),
        nidOrPassportNumber: z
            .string()
            .trim()
            .regex(nidOrPassportRegex, {
                message:
                    "Must be a valid 10, 13, or 17-digit NID or a 6-12 character Passport number",
            })
            .optional(),
        emergencyContact: z
            .string()
            .trim()
            .min(7, "Emergency contact must be at least 7 digits")
            .max(20, "Emergency contact cannot exceed 20 digits")
            .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided to update profile",
    });

export const userValidation = {
    updateMyProfileZodSchema,
};