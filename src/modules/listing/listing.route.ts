import { Router } from "express";
import { listingController } from "./listing.controller";

const router = Router();

router.get("/", listingController.getAllPublicListings);
router.get("/:listingId", listingController.getSinglePublicListing);

export const listingRoutes = router;
