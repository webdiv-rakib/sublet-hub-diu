import httpStatus from "http-status";
import type { Request, Response } from "express";
import type { Role } from "../../../generated/prisma/enums";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import type { IGetListingReviewsQuery } from "./review.interface";
import { reviewService } from "./review.servcie";

const createReview = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user?.userId as string;
	const result = await reviewService.createReview(tenantId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: "Review submitted successfully",
		data: result,
	});
});

const getReviewsByListing = catchAsync(async (req: Request, res: Response) => {
	const listingId = req.params.listingId as string;
	const result = await reviewService.getReviewsByListing(
		listingId,
		req.query as IGetListingReviewsQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing reviews retrieved successfully",
		meta: result.meta,
		data: {
			summary: result.summary,
			reviews: result.data,
		},
	});
});

const updateReview = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user?.userId as string;
	const reviewId = req.params.reviewId as string;

	const result = await reviewService.updateReview(tenantId, reviewId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Review updated successfully",
		data: result,
	});
});

const deleteReview = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user?.userId as string;
	const userRole = req.user?.role as Role;
	const reviewId = req.params.reviewId as string;

	await reviewService.deleteReview(userId, userRole, reviewId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Review deleted successfully",
		data: null,
	});
});

const getMyReviews = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user!.userId;
	const result = await reviewService.getMyReviews(
		tenantId,
		req.query as IGetListingReviewsQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "My reviews retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

export const reviewController = {
	createReview,
	getReviewsByListing,
	updateReview,
	deleteReview,
	getMyReviews,
};
