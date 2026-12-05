import httpStatus from "http-status";
import type { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import type { IGetPublicListingsQuery } from "./listing.interface";
import { listingService } from "./listing.service";

const getAllPublicListings = catchAsync(async (req: Request, res: Response) => {
	const result = await listingService.getAllPublicListings(
		req.query as IGetPublicListingsQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Public listings retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

const getSinglePublicListing = catchAsync(
	async (req: Request, res: Response) => {
		const listingId = req.params.listingId as string;
		const userId = req.user?.userId as string;

		const result = await listingService.getSinglePublicListing(
			listingId,
			userId,
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Listing details retrieved successfully",
			data: result,
		});
	},
);

const getListingsByLandlord = catchAsync(
	async (req: Request, res: Response) => {
		const landlordId = req.params.landlordId as string;
		const result = await listingService.getListingsByLandlord(
			landlordId,
			req.query,
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Landlord listings retrieved successfully",
			meta: result.meta,
			data: result.data,
		});
	},
);

export const listingController = {
	getAllPublicListings,
	getSinglePublicListing,
	getListingsByLandlord
};
