import { z } from "zod";
import { catchAsync } from "../utils/catchAsync";
import { NextFunction, Request, Response } from "express";

export const validateRequest = (zodSchema: z.ZodTypeAny) => {
    return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
        const payload = req.body ?? {};
        const result = await zodSchema.safeParseAsync(payload);

        if (!result.success) {
            return next(result.error);
        }

        req.body = result.data;
        next();
    });
};