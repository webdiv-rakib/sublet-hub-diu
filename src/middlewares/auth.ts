import type { NextFunction, Request, Response } from "express";
import type { JwtPayload } from "jsonwebtoken";
import type { Role } from "../../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import { catchAsync } from "../utils/catchAsync";
import { jwtUtils } from "../utils/jwt";
import config from "../config";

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

// auth(Role.ADMIN, Role.USER, Role.Author)
// auth() => ...requiredRoles => [Role.ADMIN, Role.USER, Role.AUTHOR]
export const auth = (...requiredRoles: Role[]) => {
	return catchAsync(async (req: Request, res: Response, next: NextFunction) => {
		const token = extractToken(req);

		if (!token) {
			throw new Error(
				"You are not logged in. Please log in to access this resource.",
			);
		}

		const verifiedToken = jwtUtils.verifyToken(token, config.jwt_access_secret);

		if (!verifiedToken.success) {
			throw new Error(verifiedToken.error);
		}

		const { email, name, userId, role } = verifiedToken.data as JwtPayload;

		if (requiredRoles.length && !requiredRoles.includes(role)) {
			throw new Error(
				"Forbidden. You don't have permission to access this resource.",
			);
		}

		const user = await prisma.user.findUnique({
			where: {
				id: userId,
				email,
				name,
				role,
			},
		});

		if (!user) {
			throw new Error("User not found. Please log in again.");
		}

		if (user.status === "BLOCKED") {
			throw new Error("Your account has been blocked. Please contact support.");
		}

		req.user = {
			email,
			name,
			userId,
			role,
		};

		next();
	});
};

// Populates req.user when a valid token is present; treats caller as guest otherwise
export const optionalAuth = catchAsync(
	async (req: Request, _res: Response, next: NextFunction) => {
		const token = extractToken(req);

		if (!token) {
			return next();
		}

		const verifiedToken = jwtUtils.verifyToken(token, config.jwt_access_secret);

		if (!verifiedToken.success) {
			return next();
		}

		const { email, name, userId, role } = verifiedToken.data as JwtPayload;

		const user = await prisma.user.findUnique({
			where: {
				id: userId,
				email,
				role,
			},
			select: {
				id: true,
				email: true,
				name: true,
				role: true,
				status: true,
			},
		});

		if (user && user.status !== "BLOCKED") {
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
