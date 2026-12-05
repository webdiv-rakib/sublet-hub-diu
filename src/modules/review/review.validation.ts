import { z } from "zod";

const createReviewZodSchema = z.object({
	listingId: z
		.string({ error: "Listing ID is required" })
		.uuid("Invalid listing ID format"),
	rating: z
		.number({ error: "Rating is required" })
		.int("Rating must be a whole number")
		.min(1, "Rating must be at least 1")
		.max(5, "Rating cannot exceed 5"),
	comment: z
		.string({ error: "Comment is required" })
		.trim()
		.min(5, "Comment must be at least 5 characters long")
		.max(1000, "Comment cannot exceed 1000 characters"),
});

const updateReviewZodSchema = z
	.object({
		rating: z
			.number()
			.int("Rating must be a whole number")
			.min(1, "Rating must be at least 1")
			.max(5, "Rating cannot exceed 5")
			.optional(),
		comment: z
			.string()
			.trim()
			.min(5, "Comment must be at least 5 characters long")
			.max(1000, "Comment cannot exceed 1000 characters")
			.optional(),
	})
	.refine((data) => data.rating !== undefined || data.comment !== undefined, {
		message: "Provide at least rating or comment to update",
	});

export const reviewValidation = {
	createReviewZodSchema,
	updateReviewZodSchema,
};
