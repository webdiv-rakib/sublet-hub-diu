import { z } from "zod";

const toggleWishlistZodSchema = z.object({
	listingId: z
		.string({ error: "Listing ID is required" })
		.uuid("Invalid listing ID format"),
});

export const wishlistValidation = {
	toggleWishlistZodSchema,
};
