import { Router } from "express";
import { authController } from "./auth.controller";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";

const router = Router();

router.post("/register", authController.registerUser);
router.post("/login", authController.loginUser);
router.get(
	"/me",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	authController.getMe,
);
router.post("/refresh-token", authController.refreshToken);
router.post("/google-login", authController.googleLogin);

export const authRoutes = router;
