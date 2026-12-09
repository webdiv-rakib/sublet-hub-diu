import type { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import type { JwtPayload } from "jsonwebtoken";
import type { Role } from "../../generated/prisma/enums";
import config from "../config";
import { prisma } from "../lib/prisma";
import { AppError } from "../utils/AppError";
import { catchAsync } from "../utils/catchAsync";
import { jwtUtils } from "../utils/jwt";

declare global {
	namespace Express {
		interface Request {
			user?: {
				email: string;
				name: string;
				userId: string;
				role: Role;
			};
		}
	}
}

const extractToken = (req: Request): string | undefined => {
	if (req.cookies?.accessToken) {
		return req.cookies.accessToken;
	}
	if (req.headers.authorization?.startsWith("Bearer ")) {
		return req.headers.authorization.split(" ")[1];
	}
	return req.headers.authorization;
};

export const auth = (...requiredRoles: Role[]) => {
	return catchAsync(
		async (req: Request, _res: Response, next: NextFunction) => {
			const token = extractToken(req);

			if (!token) {
				throw new AppError(
					httpStatus.UNAUTHORIZED,
					"You are not logged in. Please log in to access this resource.",
				);
			}

			const verifiedToken = jwtUtils.verifyToken(
				token,
				config.jwt_access_secret,
			);

			if (!verifiedToken.success || !verifiedToken.data) {
				throw new AppError(
					httpStatus.UNAUTHORIZED,
					verifiedToken.error || "Invalid or expired token",
				);
			}

			const { email, userId, role, iat } = verifiedToken.data as JwtPayload;

			if (requiredRoles.length && !requiredRoles.includes(role)) {
				throw new AppError(
					httpStatus.FORBIDDEN,
					"Forbidden. You don't have permission to access this resource.",
				);
			}

			const user = await prisma.user.findUnique({
				where: {
					id: userId,
				},
			});

			if (!user || user.email !== email || user.role !== role) {
				throw new AppError(
					httpStatus.UNAUTHORIZED,
					"User not found. Please log in again.",
				);
			}

			if (user.status === "BLOCKED") {
				throw new AppError(
					httpStatus.FORBIDDEN,
					"Your account has been blocked. Please contact support.",
				);
			}

			if (user.passwordChangedAt && iat) {
				const passwordChangedTimestamp = Math.floor(
					user.passwordChangedAt.getTime() / 1000,
				);
				if (passwordChangedTimestamp > iat) {
					throw new AppError(
						httpStatus.UNAUTHORIZED,
						"Password was recently changed. Please log in again.",
					);
				}
			}

			req.user = {
				email: user.email,
				name: user.name,
				userId: user.id,
				role: user.role,
			};

			next();
		},
	);
};

// Populates req.user when a valid token is present; treats caller as guest otherwise
export const optionalAuth = catchAsync(
	async (req: Request, _res: Response, next: NextFunction) => {
		const token = extractToken(req);

		if (!token) {
			return next();
		}

		const verifiedToken = jwtUtils.verifyToken(token, config.jwt_access_secret);

		if (!verifiedToken.success || !verifiedToken.data) {
			return next();
		}

		const { email, userId, role, iat } = verifiedToken.data as JwtPayload;

		const user = await prisma.user.findUnique({
			where: {
				id: userId,
			},
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				status: true,
				passwordChangedAt: true,
			},
		});

		const isPasswordStale = Boolean(
			user?.passwordChangedAt &&
				iat &&
				Math.floor(user.passwordChangedAt.getTime() / 1000) > iat,
		);

		if (
			user &&
			user.email === email &&
			user.role === role &&
			user.status !== "BLOCKED" &&
			!isPasswordStale
		) {
			req.user = {
				email: user.email,
				name: user.name,
				userId: user.id,
				role: user.role,
			};
		}

		next();
	},
);
