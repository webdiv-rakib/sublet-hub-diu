import { Request, Response } from "express";
import httpStatus from "http-status";

import { userService } from "./user.service";
import { catchAsync } from "../../utils/catchAsync";
import { sendResponse } from "../../utils/sendResponse";

const updateAvatar = catchAsync(async (req: Request, res: Response) => {
    const userId = req.user?.userId as string;
    const result = await userService.updateUserAvatar(userId, req.file);

    sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Profile avatar updated successfully",
        data: result,
    });
});

export const userController = {
    updateAvatar,
};