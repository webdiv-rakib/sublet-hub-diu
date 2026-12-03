import httpStatus from "http-status";
import { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";
import { adminService } from "./admin.service";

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

export const adminController = {
    verifyUserIdentity,
};