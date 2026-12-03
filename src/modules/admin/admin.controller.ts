import httpStatus from "http-status";
import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { adminService } from "./admin.service";
import { IGetAllUsersQuery } from "./admin.interface";

const verifyUserIdentity = catchAsync(async (req: Request, res: Response) => {
    const targetUserId = req.params.userId as string;
    const result = await adminService.verifyUserIdentity(targetUserId, req.body);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: req.body.isIdentityVerified
            ? "User identity verified successfully"
            : "User identity verification revoked",
        data: result,
    });
});

const getAllUsers = catchAsync(async (req: Request, res: Response) => {
	const result = await adminService.getAllUsers(
		req.query as IGetAllUsersQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Users retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

const updateUserStatus = catchAsync(async (req: Request, res: Response) => {
	const adminId = req.user?.userId as string;
	const targetUserId = req.params.userId as string;
	const result = await adminService.updateUserStatus(
		adminId,
		targetUserId,
		req.body,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User status updated successfully",
		data: result,
	});
});

export const adminController = {
    verifyUserIdentity,
    getAllUsers,
    updateUserStatus
};