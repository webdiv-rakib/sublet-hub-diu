import { Router } from "express";
import { userController } from "./user.controller";
import { upload } from "../../lib/multer";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";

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

export const userRoutes = router;
