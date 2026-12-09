import type { CookieOptions, Request, Response } from "express";
import httpStatus from "http-status";
import config from "../../config";
import { AppError } from "../../utils/AppError";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import type { IRequestUser } from "./auth.interface";
import { authService } from "./auth.service";

const getCookieOptions = (maxAge?: number): CookieOptions => {
	const isProduction = config.node_env === "production";
	return {
		httpOnly: true,
		secure: isProduction,
		sameSite: isProduction ? "none" : "lax",
		...(maxAge !== undefined && { maxAge }),
	};
};

const ACCESS_COOKIE_MAX_AGE = 1000 * 60 * 60 * 24; // 1 day
const REFRESH_COOKIE_MAX_AGE = 1000 * 60 * 60 * 24 * 7; // 7 days

const registerUser = catchAsync(async (req: Request, res: Response) => {
	const result = await authService.registerUser(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: { email: result.email },
	});
});

const loginUser = catchAsync(async (req: Request, res: Response) => {
	const payload = req.body;
	const result = await authService.loginUser(payload);
	const { accessToken, refreshToken, user } = result;

	res.cookie(
		"accessToken",
		accessToken,
		getCookieOptions(ACCESS_COOKIE_MAX_AGE),
	);
	res.cookie(
		"refreshToken",
		refreshToken,
		getCookieOptions(REFRESH_COOKIE_MAX_AGE),
	);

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
});

const getMe = catchAsync(async (req: Request, res: Response) => {
	const user = req.user as unknown as IRequestUser;

	if (!user) {
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			"User information is missing in the request",
		);
	}

	const result = await authService.getMe(user);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User profile fetched successfully",
		data: result,
	});
});

const refreshToken = catchAsync(async (req: Request, res: Response) => {
	const authHeader = req.headers?.authorization;
	const headerToken = authHeader?.startsWith("Bearer ")
		? authHeader.split(" ")[1]
		: authHeader;

	const token =
		req.cookies?.refreshToken || req.body?.refreshToken || headerToken;

	if (!token) {
		throw new AppError(httpStatus.UNAUTHORIZED, "Refresh token is missing");
	}

	const result = await authService.refreshToken(token);
	const { accessToken, refreshToken: newRefreshToken } = result;

	res.cookie(
		"accessToken",
		accessToken,
		getCookieOptions(ACCESS_COOKIE_MAX_AGE),
	);
	res.cookie(
		"refreshToken",
		newRefreshToken,
		getCookieOptions(REFRESH_COOKIE_MAX_AGE),
	);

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

const googleLogin = catchAsync(async (req: Request, res: Response) => {
	const payload = req.body;
	const result = await authService.googleLogin(payload);
	const { accessToken, refreshToken, user } = result;

	res.cookie(
		"accessToken",
		accessToken,
		getCookieOptions(ACCESS_COOKIE_MAX_AGE),
	);
	res.cookie(
		"refreshToken",
		refreshToken,
		getCookieOptions(REFRESH_COOKIE_MAX_AGE),
	);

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
});

const forgotPassword = catchAsync(async (req: Request, res: Response) => {
	const result = await authService.forgotPassword(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `OTP sent to email: ${req.body.email}`,
		data: result, // Returns { otp } in development, null in production
	});
});

const resetPassword = catchAsync(async (req: Request, res: Response) => {
	await authService.resetPassword(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Password changed successfully",
		data: null,
	});
});

const verifyEmail = catchAsync(async (req: Request, res: Response) => {
	const result = await authService.verifyEmail(req.body);
	const { accessToken, refreshToken, user, profile } = result;

	res.cookie(
		"accessToken",
		accessToken,
		getCookieOptions(ACCESS_COOKIE_MAX_AGE),
	);
	res.cookie(
		"refreshToken",
		refreshToken,
		getCookieOptions(REFRESH_COOKIE_MAX_AGE),
	);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: "Email verified and account created successfully",
		data: {
			user,
			profile,
			accessToken,
			refreshToken,
		},
	});
});

const resendVerificationOtp = catchAsync(
	async (req: Request, res: Response) => {
		await authService.resendVerificationOtp(req.body);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: `Verification OTP resent to ${req.body.email}`,
			data: null,
		});
	},
);

const logoutUser = catchAsync(async (_req: Request, res: Response) => {
	const cookieOptions = getCookieOptions();

	res.clearCookie("accessToken", cookieOptions);
	res.clearCookie("refreshToken", cookieOptions);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User logged out successfully",
		data: null,
	});
});

const changePassword = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?.userId as string;
	await authService.changePassword(userId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Password changed successfully",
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
	resendVerificationOtp,
	logoutUser,
	changePassword,
};
