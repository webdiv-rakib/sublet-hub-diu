import httpStatus from "http-status";
import type { Request, Response } from "express";
import { userService } from "./user.service";
import { catchAsync } from "../../utils/catchAsync";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";

const uploadProfileImage = catchAsync(async (req: Request, res: Response) => {
	if (!req.file) {
		throw new AppError(httpStatus.BAD_REQUEST, "No file uploaded");
	}

	const userId = req.user?.userId as string;

	const result = await userService.uploadProfileImage(req.file.buffer, userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Image Uploaded Successfully",
		data: result,
	});
});

const deleteProfileImage = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?.userId as string;
	const result = await userService.deleteProfileImage(userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Profile image removed successfully",
		data: result,
	});
});

const updateMyProfile = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?.userId as string;
	const result = await userService.updateMyProfile(userId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Profile updated successfully",
		data: result,
	});
});

const getMyProfile = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user!.userId;
	const result = await userService.getMyProfile(userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User profile retrieved successfully",
		data: result,
	});
});

export const userController = {
	uploadProfileImage,
	deleteProfileImage,
	updateMyProfile,
	getMyProfile,
};
