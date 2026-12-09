import { z } from "zod";
import { BOOST_PLANS } from "./payment-main.service";

const boostPlanKeys = Object.keys(BOOST_PLANS) as [
	keyof typeof BOOST_PLANS,
	...(keyof typeof BOOST_PLANS)[],
];

const boostListingValidationSchema = z.object({
	listingId: z
		.string({
			error: "Listing ID is required and must be a string",
		})
		.uuid("Invalid listing ID format"),
	plan: z.enum(boostPlanKeys, {
		error: "Plan must be one of 7_DAYS, 15_DAYS, or 30_DAYS",
	}),
});

export const paymentValidation = {
	boostListingValidationSchema,
};
