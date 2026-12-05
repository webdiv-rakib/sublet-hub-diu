import { Router } from "express";
import { userController } from "./user.controller";
import { upload } from "../../lib/multer";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { userValidation } from "./user.validation";

const router = Router();

router.patch(
	"/profile-image",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	upload.single("profileImage"),
	userController.uploadProfileImage,
);

router.delete(
	"/profile-image",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	userController.deleteProfileImage,
);

router.patch(
	"/update-my-profile",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	validateRequest(userValidation.updateMyProfileZodSchema),
	userController.updateMyProfile,
);

router.get(
	"/my-profile",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	userController.getMyProfile,
);

export const userRoutes = router;
