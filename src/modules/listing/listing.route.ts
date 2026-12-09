import { Router } from "express";
import { listingController } from "./listing.controller";
import { optionalAuth } from "../../middlewares/auth";

const router = Router();

router.get("/", optionalAuth, listingController.getAllPublicListings);
router.get(
	"/landlord/:landlordId",
	optionalAuth,
	listingController.getListingsByLandlord,
);
router.get(
	"/:listingId",
	optionalAuth,
	listingController.getSinglePublicListing,
);

export const listingRoutes = router;
