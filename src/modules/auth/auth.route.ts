import { Router } from "express";
import { authController } from "./auth.controller";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { authValidation } from "./auth.validation";

const router = Router();

router.post(
	"/register",
	validateRequest(authValidation.registerUserZodSchema),
	authController.registerUser,
);

router.post(
	"/login",
	validateRequest(authValidation.loginUserZodSchema),
	authController.loginUser,
);

router.get(
	"/me",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	authController.getMe,
);

router.post("/refresh-token", authController.refreshToken);

router.post(
	"/google-login",
	validateRequest(authValidation.googleLoginZodSchema),
	authController.googleLogin,
);

router.post(
	"/forgot-password",
	validateRequest(authValidation.forgotPasswordZodSchema),
	authController.forgotPassword,
);

router.post(
	"/reset-password",
	validateRequest(authValidation.resetPasswordZodSchema),
	authController.resetPassword,
);

router.post(
	"/verify-email",
	validateRequest(authValidation.verifyEmailZodSchema),
	authController.verifyEmail,
);

router.post(
	"/resend-verification-otp",
	validateRequest(authValidation.resendVerificationZodSchema),
	authController.resendVerificationOtp,
);

router.post(
	"/change-password",
	auth(Role.ADMIN, Role.LANDLORD, Role.TENANT),
	validateRequest(authValidation.changePasswordZodSchema),
	authController.changePassword,
);

router.post("/logout", authController.logoutUser);

export const authRoutes = router;
