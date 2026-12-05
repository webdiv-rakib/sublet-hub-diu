import { Router } from "express";
import { Role } from "../../../generated/prisma/enums";
import { auth } from "../../middlewares/auth";
import { validateRequest } from "../../middlewares/validateRequest";
import { wishlistController } from "./wishlist.controller";
import { wishlistValidation } from "./wishlist.validation";

const router = Router();

router.post(
	"/toggle",
	auth(Role.TENANT),
	validateRequest(wishlistValidation.toggleWishlistZodSchema),
	wishlistController.toggleSavedListing,
);

router.get(
	"/my-wishlist",
	auth(Role.TENANT),
	wishlistController.getMySavedListings,
);

router.delete(
	"/:listingId",
	auth(Role.TENANT),
	wishlistController.removeSavedListing,
);

export const wishlistRoutes = router;
