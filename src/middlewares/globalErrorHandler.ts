import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import multer from "multer";
import { ZodError } from "zod";
import { Prisma } from "../../generated/prisma/client";
import config from "../config";
import { AppError } from "../utils/AppError";

interface IErrorSource {
	path: string;
	message: string;
}

export const globalErrorHandler = async (
	// biome-ignore lint/suspicious/noExplicitAny: Express error middleware accepts unknown error shapes
	err: any,
	_req: Request,
	res: Response,
	_next: NextFunction,
) => {
	if (config.node_env === "development") {
		console.log("Error from Global Error Handler", err);
	}

	let statusCode: number = httpStatus.INTERNAL_SERVER_ERROR;
	let errorMessage = err?.message || "Internal Server Error";
	const errorName = err?.name || "Internal Server Error";
	let isOperational = false;
	let errorSources: IErrorSource[] | undefined;

	if (err instanceof AppError) {
		statusCode = err.statusCode;
		errorMessage = err.message;
		isOperational = true;
	} else if (err instanceof ZodError) {
		statusCode = httpStatus.BAD_REQUEST;
		errorMessage =
			err.issues.map((issue) => issue.message).join(", ") || "Validation error";
		errorSources = err.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
		}));
		isOperational = true;
	} else if (err instanceof multer.MulterError) {
		statusCode = httpStatus.BAD_REQUEST;
		errorMessage = err.message;
		isOperational = true;
	} else if (err instanceof Prisma.PrismaClientValidationError) {
		statusCode = httpStatus.BAD_REQUEST;
		errorMessage = "You have provided incorrect field type or missing fields";
		isOperational = true;
	} else if (err instanceof Prisma.PrismaClientKnownRequestError) {
		if (err.code === "P2002") {
			statusCode = httpStatus.CONFLICT;
			errorMessage = "Duplicate value already exists";
			isOperational = true;
		} else if (err.code === "P2003") {
			statusCode = httpStatus.BAD_REQUEST;
			errorMessage = "Foreign key constraint failed";
			isOperational = true;
		} else if (err.code === "P2025") {
			statusCode = httpStatus.NOT_FOUND;
			errorMessage = "Requested record was not found";
			isOperational = true;
		}
	} else if (err instanceof Prisma.PrismaClientInitializationError) {
		if (err.errorCode === "P1000") {
			statusCode = httpStatus.UNAUTHORIZED;
			errorMessage = "Database authentication failed";
		} else if (err.errorCode === "P1001") {
			statusCode = httpStatus.SERVICE_UNAVAILABLE;
			errorMessage = "Cannot reach database server";
		}
	} else if (err instanceof Prisma.PrismaClientUnknownRequestError) {
		statusCode = httpStatus.INTERNAL_SERVER_ERROR;
		errorMessage = "Error occurred during query execution";
	} else if (err instanceof Error) {
		errorMessage = err.message;
	}

	const isDev = config.node_env === "development";
	const exposeMessage = isDev || isOperational || statusCode < 500;

	res.status(statusCode).json({
		success: false,
		statusCode,
		name: exposeMessage ? errorName : "Internal Server Error",
		message: exposeMessage ? errorMessage : "Internal Server Error",
		...(errorSources && exposeMessage ? { errorSources } : {}),
		error: isDev ? err : undefined,
		stack: isDev ? err?.stack : undefined,
	});
};
