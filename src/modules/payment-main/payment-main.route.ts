import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { paymentController } from "./payment-main.controller";
import { Role } from "../../../generated/prisma/enums";

const router = Router();

router.post(
	"/boost-listing",
	auth(Role.LANDLORD),
	paymentController.boostListing,
);

// boost listing callback url
router.get(
	"/boost-listing/payment/callback",
	paymentController.boostListingCallback,
);

export const paymentRoutes = router;
