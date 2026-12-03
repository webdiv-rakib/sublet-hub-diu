import { z } from "zod";
import { ApplicationStatus, Gender, ListingStatus, RoomType } from "../../../generated/prisma/enums";

const createListingZodSchema = z.object({
    title: z
        .string()
        .trim()
        .min(5, "Title must be at least 5 characters long")
        .max(120, "Title cannot exceed 120 characters"),
    description: z
        .string()
        .trim()
        .min(20, "Description must be at least 20 characters long")
        .max(2000, "Description cannot exceed 2000 characters"),
    location: z
        .string()
        .trim()
        .min(3, "Location is required")
        .max(200, "Location cannot exceed 200 characters"),
    city: z
        .string()
        .trim()
        .min(2, "City is required")
        .max(80, "City cannot exceed 80 characters"),
    rentAmount: z
        .number({ error: "Rent amount must be a number" })
        .positive("Rent amount must be greater than 0"),
    depositAmount: z
        .number({ error: "Deposit amount must be a number" })
        .min(0, "Deposit amount cannot be negative"),
    roomType: z.nativeEnum(RoomType, {
        error: "Invalid room type",
    }),
    preferredGender: z
        .nativeEnum(Gender, { error: "Invalid preferred gender" })
        .optional(),
    amenities: z.array(z.string().trim()).default([]),
    availableFrom: z
        .string()
        .trim()
        .refine((val) => !Number.isNaN(Date.parse(val)), {
            message: "Invalid date format for availableFrom (use YYYY-MM-DD)",
        }),
});

const updateListingZodSchema = z
    .object({
        title: z
            .string()
            .trim()
            .min(5, "Title must be at least 5 characters long")
            .max(120, "Title cannot exceed 120 characters")
            .optional(),
        description: z
            .string()
            .trim()
            .min(20, "Description must be at least 20 characters long")
            .max(2000, "Description cannot exceed 2000 characters")
            .optional(),
        location: z
            .string()
            .trim()
            .min(3, "Location is required")
            .max(200, "Location cannot exceed 200 characters")
            .optional(),
        city: z
            .string()
            .trim()
            .min(2, "City is required")
            .max(80, "City cannot exceed 80 characters")
            .optional(),
        rentAmount: z
            .number({ error: "Rent amount must be a number" })
            .positive("Rent amount must be greater than 0")
            .optional(),
        depositAmount: z
            .number({ error: "Deposit amount must be a number" })
            .min(0, "Deposit amount cannot be negative")
            .optional(),
        roomType: z
            .nativeEnum(RoomType, {
                error: "Invalid room type",
            })
            .optional(),
        preferredGender: z
            .nativeEnum(Gender, { error: "Invalid preferred gender" })
            .nullable()
            .optional(),
        amenities: z.array(z.string().trim()).optional(),
        availableFrom: z
            .string()
            .trim()
            .refine((val) => !Number.isNaN(Date.parse(val)), {
                message: "Invalid date format for availableFrom (use YYYY-MM-DD)",
            })
            .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided to update the listing",
    });

const updateListingImagesZodSchema = z.object({
    removeImages: z
        .array(z.string().url("Each image to remove must be a valid URL"))
        .optional()
        .default([]),
});

const updateListingStatusZodSchema = z.object({
    status: z.enum([ListingStatus.AVAILABLE, ListingStatus.OCCUPIED], {
        error: "Status must be either AVAILABLE or OCCUPIED",
    }),
});

const updateApplicationStatusZodSchema = z.object({
	status: z.enum([ApplicationStatus.APPROVED, ApplicationStatus.REJECTED], {
		error: "Status must be either APPROVED or REJECTED",
	}),
});

export const landlordValidation = {
    createListingZodSchema,
    updateListingZodSchema,
    updateListingImagesZodSchema,
    updateListingStatusZodSchema,
    updateApplicationStatusZodSchema
};
