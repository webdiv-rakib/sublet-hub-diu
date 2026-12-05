import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { reviewController } from "./review.controller";
import { reviewValidation } from "./review.validation";

const router = Router();

router.post(
	"/",
	auth(Role.TENANT),
	validateRequest(reviewValidation.createReviewZodSchema),
	reviewController.createReview,
);

router.get("/listing/:listingId", reviewController.getReviewsByListing);

router.patch(
	"/:reviewId",
	auth(Role.TENANT),
	validateRequest(reviewValidation.updateReviewZodSchema),
	reviewController.updateReview,
);

router.delete(
	"/:reviewId",
	auth(Role.TENANT, Role.ADMIN),
	reviewController.deleteReview,
);

router.get(
	"/my-reviews",
	auth(Role.TENANT),
	reviewController.getMyReviews,
);

export const reviewRoutes = router;
