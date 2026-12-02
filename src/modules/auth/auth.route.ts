import { Router } from "express";
import { authController } from "./auth.controller";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { authValidation } from "./auth.validation";

const router = Router();

router.post("/register", validateRequest(authValidation.registerUserZodSchema), authController.registerUser);
router.post("/login", validateRequest(authValidation.loginUserZodSchema), authController.loginUser);
router.get(
	"/me",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	authController.getMe,
);
router.post("/refresh-token", authController.refreshToken);
router.post("/google-login", validateRequest(authValidation.googleLoginZodSchema), authController.googleLogin);

export const authRoutes = router;
