import httpStatus from "http-status";
import type { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import type { IGetMyWishlistQuery } from "./wishlist.interface";
import { wishlistService } from "./wishlist.service";

const toggleSavedListing = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user?.userId as string;
	const result = await wishlistService.toggleSavedListing(tenantId, req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.isSaved
			? "Listing saved to wishlist"
			: "Listing removed from wishlist",
		data: result,
	});
});

const getMySavedListings = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user?.userId as string;
	const result = await wishlistService.getMySavedListings(
		tenantId,
		req.query as IGetMyWishlistQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Saved listings retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

const removeSavedListing = catchAsync(async (req: Request, res: Response) => {
	const tenantId = req.user?.userId as string;
	const listingId = req.params.listingId as string;

	await wishlistService.removeSavedListing(tenantId, listingId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing removed from saved list",
		data: null,
	});
});

export const wishlistController = {
	toggleSavedListing,
	getMySavedListings,
	removeSavedListing,
};
