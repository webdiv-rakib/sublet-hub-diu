import type { Request, Response } from "express";
import httpStatus from "http-status";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { paymentService } from "./payment-main.service";

const boostListing = catchAsync(async (req: Request, res: Response) => {
	const landlordId = req.user!.userId;
	const result = await paymentService.boostListing(landlordId, req.body);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "bKash payment initiated successfully",
		data: result,
	});
});

const boostListingCallback = catchAsync(async (req: Request, res: Response) => {
	const { redirectUrl } = await paymentService.boostListingCallback(req.query);
	res.redirect(redirectUrl);
});

export const paymentController = {
	boostListing,
	boostListingCallback,
};
