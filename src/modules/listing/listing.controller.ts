import httpStatus from "http-status";
import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { IGetPublicListingsQuery } from "./listing.interface";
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
        const result = await listingService.getSinglePublicListing(listingId);

        sendResponse(res, {
            statusCode: httpStatus.OK,
            success: true,
            message: "Listing details retrieved successfully",
            data: result,
        });
    },
);

export const listingController = {
    getAllPublicListings,
    getSinglePublicListing,
};