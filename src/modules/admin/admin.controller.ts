import httpStatus from "http-status";
import type { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { adminService } from "./admin.service";
import type { IGetAllUsersQuery } from "./admin.interface";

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
	const result = await adminService.getAllUsers(req.query as IGetAllUsersQuery);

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

const verifyListingStatus = catchAsync(async (req: Request, res: Response) => {
	const listingId = req.params.listingId as string;
	const result = await adminService.verifyListingStatus(listingId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message:
			result.status === "AVAILABLE"
				? "Listing verified and marked as AVAILABLE"
				: "Listing has been BLOCKED",
		data: result,
	});
});

const getAllAdminListings = catchAsync(async (req: Request, res: Response) => {
	const result = await adminService.getAllAdminListings(req.query);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "All listings retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

const getAdminDashboardStats = catchAsync(
	async (_req: Request, res: Response) => {
		const result = await adminService.getAdminDashboardStats();

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Admin dashboard statistics retrieved successfully",
			data: result,
		});
	},
);

const deleteListingByAdmin = catchAsync(async (req: Request, res: Response) => {
	const listingId = req.params.listingId as string;
	await adminService.deleteListingByAdmin(listingId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing deleted permanently by admin",
		data: null,
	});
});

const getAllPayments = catchAsync(async (req: Request, res: Response) => {
	const result = await adminService.getAllPayments(req.query);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "All payments fetched successfully",
		meta: result.meta,
		data: {
			summary: result.summary,
			payments: result.data,
		},
	});
});

export const adminController = {
	verifyUserIdentity,
	getAllUsers,
	updateUserStatus,
	verifyListingStatus,
	getAllAdminListings,
	getAdminDashboardStats,
	deleteListingByAdmin,
	getAllPayments,
};
