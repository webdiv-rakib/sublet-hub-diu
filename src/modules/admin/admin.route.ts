import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { adminValidation } from "./admin.validation";
import { adminController } from "./admin.controller";

const router = Router();
router.get("/users", auth(Role.ADMIN), adminController.getAllUsers);

router.patch(
	"/users/:userId/status",
	auth(Role.ADMIN),
	validateRequest(adminValidation.updateUserStatusZodSchema),
	adminController.updateUserStatus,
);

router.patch(
	"/users/:userId/verify-identity",
	auth(Role.ADMIN),
	validateRequest(adminValidation.verifyUserIdentityZodSchema),
	adminController.verifyUserIdentity,
);

router.patch(
	"/listings/:listingId/verify",
	auth(Role.ADMIN),
	validateRequest(adminValidation.verifyListingStatusZodSchema),
	adminController.verifyListingStatus,
);

export const adminRoutes = router;
