import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { userController } from "./user.controller";
import { upload } from "../../lib/multer";

const router = Router();

router.patch(
	"/update-avatar",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	upload.single("avatar"),
	userController.updateAvatar
);

export const userRoutes = router;