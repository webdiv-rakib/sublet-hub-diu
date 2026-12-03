import httpStatus from "http-status";
import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { landlordService } from "./landlord.service";
import { AppError } from "../../utils/AppError";
import { landlordValidation } from "./landloard.validation";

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

export const landlordController = {
    createListing,
};