import httpStatus from "http-status";
import type { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { authService } from "./auth.service";
import { sendResponse } from "../../utils/sendResponse";
import type { IRequestUser } from "./auth.interface";
import { AppError } from "../../utils/AppError";
import config from "../../config";
import { authValidation } from "./auth.validation";

const registerUser = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const payload = authValidation.registerUserZodSchema.safeParse(req.body);
		if (!payload.success) {
			throw new Error(payload.error.issues[0]?.message);
		}
		const result = await authService.registerUser(payload.data as any);
		const { accessToken, refreshToken, user, profile } = result;

		res.cookie("accessToken", accessToken, {
			httpOnly: true,
			secure: false,
			sameSite: "lax",
			maxAge: 1000 * 60 * 60 * 24,
		});
		res.cookie("refreshToken", refreshToken, {
			httpOnly: true,
			secure: false,
			sameSite: "lax",
			maxAge: 1000 * 60 * 60 * 24 * 7,
		});

		sendResponse(res, {
			statusCode: httpStatus.CREATED,
			success: true,
			message: "User register successfully",
			data: {
				accessToken,
				refreshToken,
				user,
				profile,
			},
		});
	},
);

const loginUser = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const payload = req.body;
		const result = await authService.loginUser(payload);
		const { accessToken, refreshToken, user } = result;

		res.cookie("accessToken", accessToken, {
			httpOnly: true,
			secure: false,
			sameSite: "none",
			maxAge: 1000 * 60 * 60 * 24, // 24 hour or 1 day
		});
		res.cookie("refreshToken", refreshToken, {
			httpOnly: true,
			secure: false,
			sameSite: "none",
			maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
		});
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "User logged in successfully",
			data: {
				accessToken,
				refreshToken,
				user,
			},
		});
	},
);

const getMe = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const user = req.user as unknown as IRequestUser;

		if (!user) {
			throw new Error("User information is missing in the request");
		}

		const result = await authService.getMe(user);
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "User profile fetched successfully",
			data: result,
		});
	},
);

const refreshToken = catchAsync(async (req: Request, res: Response) => {
	const token =
		req.cookies?.refreshToken ||
		req.body?.refreshToken ||
		req.headers?.authorization;

	if (!token) {
		throw new AppError(httpStatus.UNAUTHORIZED, "Refresh token is missing");
	}

	const result = await authService.refreshToken(token);
	const { accessToken, refreshToken: newRefreshToken } = result;

	const isProduction = config.node_env === "production";

	res.cookie("accessToken", accessToken, {
		httpOnly: true,
		secure: isProduction,
		sameSite: isProduction ? "none" : "lax",
		maxAge: 1000 * 60 * 60 * 24, // 1 day
	});

	res.cookie("refreshToken", newRefreshToken, {
		httpOnly: true,
		secure: isProduction,
		sameSite: isProduction ? "none" : "lax",
		maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "New tokens generated successfully",
		data: {
			accessToken,
			refreshToken: newRefreshToken,
		},
	});
});

const googleLogin = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const payload = req.body;
		const result = await authService.googleLogin(payload);
		const { accessToken, refreshToken } = result;

		res.cookie("accessToken", accessToken, {
			httpOnly: true,
			secure: false,
			sameSite: "none",
			maxAge: 1000 * 60 * 60 * 24, // 24 hour or 1 day
		});
		res.cookie("refreshToken", refreshToken, {
			httpOnly: true,
			secure: false,
			sameSite: "none",
			maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
		});
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "User logged in successfully",
			data: {
				accessToken,
				refreshToken,
			},
		});
	},
);

const forgotPassword = catchAsync(
	async (req: Request, res: Response) => {
		const result = await authService.forgotPassword(req.body);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: `OTP sent to email: ${req.body.email}`,
			data: result, // Returns { otp } in development, null in production
		});
	}
);

const resetPassword = catchAsync(
	async (req: Request, res: Response) => {
		await authService.resetPassword(req.body);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Password changed successfully",
			data: null,
		});
	}
);

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
	const result = await authService.verifyEmail(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Email verified successfully",
		data: result,
	});
});

const resendVerificationOtp = catchAsync(async (req: Request, res: Response) => {
	await authService.resendVerificationOtp(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `Verification OTP resent to ${req.body.email}`,
		data: null,
	});
});

export const authController = {
	registerUser,
	loginUser,
	getMe,
	refreshToken,
	googleLogin,
	forgotPassword,
	resetPassword,
	verifyEmail,
	resendVerificationOtp
};
