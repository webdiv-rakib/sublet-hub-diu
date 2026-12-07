import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { paymentController } from "./payment-main.controller";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { paymentValidation } from "./payment-main.validation";

const router = Router();

router.post(
	"/boost-listing",
	auth(Role.LANDLORD),
	validateRequest(paymentValidation.boostListingValidationSchema),
	paymentController.boostListing,
);

// boost listing callback url
router.get(
	"/boost-listing/payment/callback",
	paymentController.boostListingCallback,
);

export const paymentRoutes = router;
