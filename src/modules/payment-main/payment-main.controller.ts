import httpStatus from "http-status";
import type { NextFunction, Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { paymentService } from "./payment-main.service";
import { sendResponse } from "../../utils/sendResponse";

const boostListing = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		const landlordId = req.user!.userId;
		const result = await paymentService.boostListing(landlordId, req.body);
		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "bKash payment initiated successfully",
			data: result,
		});
	},
);

const boostListingCallback = catchAsync(
	async (req: Request, res: Response, next: NextFunction) => {
		console.log(req.query);
		const { executedPaymentResult, redirectUrl } =
			await paymentService.boostListingCallback(req.query);

		console.log(executedPaymentResult, "callback controller");
		res.redirect(redirectUrl);
	},
);

export const paymentController = {
	boostListing,
	boostListingCallback,
};
