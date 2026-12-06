import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { upload } from "../../lib/multer";
import { landlordController } from "./landloard.controller";
import { validateRequest } from "../../middlewares/validateRequest";
import { landlordValidation } from "./landloard.validation";

const router = Router();

router.post(
	"/listings",
	auth(Role.LANDLORD),
	upload.array("images", 5),
	landlordController.createListing,
);

router.get("/listings", auth(Role.LANDLORD), landlordController.getMyListings);

router.get(
	"/listings/:listingId",
	auth(Role.LANDLORD),
	landlordController.getSingleMyListing,
);

router.patch(
	"/listings/:listingId",
	auth(Role.LANDLORD),
	validateRequest(landlordValidation.updateListingZodSchema),
	landlordController.updateListing,
);

router.patch(
	"/listings/:listingId/images",
	auth(Role.LANDLORD),
	upload.array("images", 5),
	landlordController.updateListingImages,
);

router.patch(
	"/listings/:listingId/status",
	auth(Role.LANDLORD),
	validateRequest(landlordValidation.updateListingStatusZodSchema),
	landlordController.updateListingStatus,
);

router.delete(
	"/listings/:listingId",
	auth(Role.LANDLORD),
	landlordController.deleteListing,
);

router.get(
	"/dashboard-stats",
	auth(Role.LANDLORD),
	landlordController.getLandlordDashboardStats,
);

router.get(
	"/payments",
	auth(Role.LANDLORD),
	landlordController.getMyPayments,
);

export const landlordRoutes = router;
