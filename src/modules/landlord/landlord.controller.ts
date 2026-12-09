import httpStatus from "http-status";
import type { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { landlordService } from "./landlord.service";
import { AppError } from "../../utils/AppError";
import { landlordValidation } from "./landlord.validation";
import type { IGetMyListingsQuery } from "./landlord.interface";

const createListing = catchAsync(async (req: Request, res: Response) => {
	if (!req.body?.data) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Listing data is required in 'data' field",
		);
	}

	let parsedData: unknown;
	try {
		parsedData = JSON.parse(req.body.data);
	} catch {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Invalid JSON format in 'data' field",
		);
	}

	const zodValidationResult =
		landlordValidation.createListingZodSchema.safeParse(parsedData);

	if (!zodValidationResult.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			zodValidationResult.error.issues[0]?.message || "Validation error",
		);
	}

	const landlordId = req.user?.userId as string;
	const images = (req.files as Express.Multer.File[]) || [];

	const totalBytes = images.reduce((sum, file) => sum + file.size, 0);
	if (totalBytes > 4 * 1024 * 1024) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Total upload size across all images cannot exceed 4MB",
		);
	}

	const result = await landlordService.createListing(
		landlordId,
		zodValidationResult.data,
		images,
	);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message:
			"Property listing created successfully and pending admin verification",
		data: result,
	});
});

const getMyListings = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user?.userId as string;
	const result = await landlordService.getMyListings(
		landlordId,
		req.query as IGetMyListingsQuery,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Landlord listings retrieved successfully",
		meta: result.meta,
		data: result.data,
	});
});

const getSingleMyListing = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user?.userId as string;
	const listingId = req.params.listingId as string;

	const result = await landlordService.getSingleMyListing(
		landlordId,
		listingId,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing details retrieved successfully",
		data: result,
	});
});

const updateListing = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user?.userId as string;
	const listingId = req.params.listingId as string;

	const result = await landlordService.updateListing(
		landlordId,
		listingId,
		req.body,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing updated successfully",
		data: result,
	});
});

const updateListingImages = catchAsync(async (req: Request, res: Response) => {
	let parsedData: unknown = {};

	if (req.body?.data) {
		try {
			parsedData = JSON.parse(req.body.data);
		} catch {
			throw new AppError(
				httpStatus.BAD_REQUEST,
				"Invalid JSON format in 'data' field",
			);
		}
	}

	const zodValidationResult =
		landlordValidation.updateListingImagesZodSchema.safeParse(parsedData);

	if (!zodValidationResult.success) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			zodValidationResult.error.issues[0]?.message || "Validation error",
		);
	}

	const landlordId = req.user?.userId as string;
	const listingId = req.params.listingId as string;
	const newFiles = (req.files as Express.Multer.File[]) || [];

	const totalBytes = newFiles.reduce((sum, file) => sum + file.size, 0);
	if (totalBytes > 4 * 1024 * 1024) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Total upload size across all images cannot exceed 4MB",
		);
	}

	const result = await landlordService.updateListingImages(
		landlordId,
		listingId,
		zodValidationResult.data,
		newFiles,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing images updated successfully",
		data: result,
	});
});

const updateListingStatus = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user?.userId as string;
	const listingId = req.params.listingId as string;

	const result = await landlordService.updateListingStatus(
		landlordId,
		listingId,
		req.body,
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `Listing marked as ${result.status} successfully`,
		data: result,
	});
});

const deleteListing = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user?.userId as string;
	const listingId = req.params.listingId as string;

	await landlordService.deleteListing(landlordId, listingId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Listing deleted successfully",
		data: null,
	});
});

const getLandlordDashboardStats = catchAsync(
	async (req: Request, res: Response) => {
		const landlordId = req.user?.userId as string;
		const result = await landlordService.getLandlordDashboardStats(landlordId);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Landlord dashboard statistics retrieved successfully",
			data: result,
		});
	},
);

const getMyPayments = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const landlordId = req.user!.userId;
		const result = await landlordService.getMyPayments(landlordId, req.query);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Landlord payment history fetched successfully",
			meta: result.meta,
			data: result.data,
		});
	},
);

export const landlordController = {
	createListing,
	getMyListings,
	getSingleMyListing,
	updateListing,
	updateListingImages,
	updateListingStatus,
	deleteListing,
	getLandlordDashboardStats,
	getMyPayments,
};
