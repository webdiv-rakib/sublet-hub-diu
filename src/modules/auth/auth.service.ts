import httpStatus from "http-status";
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import type {
	IGoogleLoginPayload,
	ILoginUserPayload,
	IRegisterUserPayload,
	IRequestUser,
} from "./auth.interface";
import config from "../../config";
import { AuthProvider, Role, UserStatus } from "../../../generated/prisma/enums";
import { jwtUtils } from "../../utils/jwt";
import type { JwtPayload, SignOptions } from "jsonwebtoken";
import { AppError } from "../../utils/AppError";
import { TokenPayload } from "google-auth-library";
import { googleClient } from "../../lib/googleAuth";

const registerUser = async (payload: IRegisterUserPayload) => {
	const { name, password, role, phoneNumber, gender, occupation } = payload;
	const email = payload.email.trim().toLowerCase();

	// Block direct ADMIN registration
	if (role && role !== Role.TENANT && role !== Role.LANDLORD) {
		throw new AppError(403, "You can only register as a TENANT or LANDLORD");
	}

	const isUserExists = await prisma.user.findUnique({
		where: { email },
	});

	if (isUserExists) {
		throw new AppError(409, "User with this email already exists");
	}

	const hashedPassword = await bcrypt.hash(
		password,
		Number(config.bcrypt_salt_rounds),
	);

	const createdUser = await prisma.user.create({
		data: {
			name,
			email,
			password: hashedPassword,
			role: role || Role.TENANT,
			status: UserStatus.ACTIVE,
			isEmailVerified: false,
			profile: {
				create: {
					...(phoneNumber && { phoneNumber }),
					...(gender && { gender }),
					...(occupation && { occupation }),
				},
			},
		},
		omit: { password: true },
		include: { profile: true },
	});

	const { profile, ...user } = createdUser;

	const jwtPayload = {
		userId: user.id,
		name: user.name,
		email: user.email,
		role: user.role,
	};

	const accessToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_access_secret,
		config.jwt_access_expires_in as SignOptions,
	);
	const refreshToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_refresh_secret,
		config.jwt_refresh_expires_in as SignOptions,
	);

	return {
		user,
		profile,
		accessToken,
		refreshToken,
	};
};

const loginUser = async (payload: ILoginUserPayload) => {
	const { password } = payload;
	const email = payload.email.trim().toLowerCase();

	const user = await prisma.user.findUnique({
		where: { email },
		include: { profile: true },
	});

	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, "User not found");
	}

	if (user.status === UserStatus.BLOCKED) {
		throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
	}

	// Handle accounts created via GCP Google OAuth that have no local password set
	if (!user.password) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"This account uses Google Sign-In. Please log in with Google.",
		);
	}

	const isPasswordMatched = await bcrypt.compare(password, user.password);
	if (!isPasswordMatched) {
		throw new AppError(httpStatus.UNAUTHORIZED, "Invalid email or password");
	}

	const jwtPayload = {
		userId: user.id,
		name: user.name,
		email: user.email,
		role: user.role,
	};

	const accessToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_access_secret,
		config.jwt_access_expires_in as SignOptions,
	);

	const refreshToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_refresh_secret,
		config.jwt_refresh_expires_in as SignOptions,
	);

	// Strip password before returning user data
	const { password: _, ...userWithoutPassword } = user;

	return {
		accessToken,
		refreshToken,
		user: userWithoutPassword,
	};
};

const getMe = async (user: IRequestUser) => {
	const isUserExists = await prisma.user.findUnique({
		where: {
			id: user.userId,
		},
		include: {
			profile: true,
		},
		omit: {
			password: true,
		},
	});
	if (!isUserExists) {
		throw new Error("User not found");
	}
	return isUserExists;
};

const refreshToken = async (token: string) => {
	const verifiedRefreshToken = jwtUtils.verifyToken(
		token,
		config.jwt_refresh_secret,
	);

	if (!verifiedRefreshToken.success || !verifiedRefreshToken.data) {
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			config.node_env === "development"
				? verifiedRefreshToken.error || "Invalid refresh token"
				: "Invalid or expired refresh token",
		);
	}

	const data = verifiedRefreshToken.data as JwtPayload;

	const user = await prisma.user.findUnique({
		where: { id: data.userId },
	});

	if (!user || user.status !== UserStatus.ACTIVE) {
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			"User account is inactive or no longer exists",
		);
	}

	// Invalidate token if the user changed their password after this token was issued
	if (user.passwordChangedAt && data.iat) {
		const passwordChangedTimestamp = Math.floor(
			user.passwordChangedAt.getTime() / 1000,
		);
		if (passwordChangedTimestamp > data.iat) {
			throw new AppError(
				httpStatus.UNAUTHORIZED,
				"Password was recently changed. Please log in again.",
			);
		}
	}

	const jwtPayload = {
		userId: user.id,
		name: user.name,
		email: user.email,
		role: user.role,
	};

	const accessToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_access_secret,
		config.jwt_access_expires_in as SignOptions,
	);

	const newRefreshToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_refresh_secret,
		config.jwt_refresh_expires_in as SignOptions,
	);

	return {
		accessToken,
		refreshToken: newRefreshToken,
	};
};

const googleLogin = async (payload: IGoogleLoginPayload) => {
	let googleIdTokenPayload: TokenPayload | null | undefined = null;

	try {
		const ticket = await googleClient.verifyIdToken({
			idToken: payload.idToken,
			audience: config.google_client_id,
		});
		googleIdTokenPayload = ticket.getPayload();
	} catch (error) {
		console.log('Google ID Token verification error:', error);
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			'Invalid or expired Google ID token'
		);
	}

	if (!googleIdTokenPayload) {
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			'Invalid or expired Google ID token'
		);
	}

	if (!googleIdTokenPayload.email) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Google email not found');
	}

	if (!googleIdTokenPayload.name) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			'Google account user name not found'
		);
	}

	const email = googleIdTokenPayload.email.trim().toLowerCase();

	// Check by unique email first so existing accounts link cleanly without P2002 errors
	let user = await prisma.user.findUnique({
		where: { email },
		include: { profile: true },
	});

	if (user) {
		if (user.status === UserStatus.BLOCKED) {
			throw new AppError(httpStatus.FORBIDDEN, 'Your account has been blocked');
		}

		if (!user.googleId) {
			user = await prisma.user.update({
				where: { id: user.id },
				data: {
					googleId: googleIdTokenPayload.sub,
					isEmailVerified: true,
					...(!user.avatar && googleIdTokenPayload.picture
						? { avatar: googleIdTokenPayload.picture }
						: {}),
				},
				include: { profile: true },
			});
		}
	} else {
		user = await prisma.user.create({
			data: {
				name: googleIdTokenPayload.name,
				email,
				role: Role.TENANT,
				status: UserStatus.ACTIVE,
				googleId: googleIdTokenPayload.sub,
				authProvider: AuthProvider.GOOGLE,
				avatar: googleIdTokenPayload.picture || null,
				isEmailVerified: true,
				profile: {
					create: {},
				},
			},
			include: { profile: true },
		});
	}

	const jwtPayload = {
		userId: user.id,
		name: user.name,
		email: user.email,
		role: user.role,
	};

	const accessToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_access_secret,
		config.jwt_access_expires_in as SignOptions
	);
	const refreshToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_refresh_secret,
		config.jwt_refresh_expires_in as SignOptions
	);

	const { password: _, ...userWithoutPassword } = user;

	return {
		accessToken,
		refreshToken,
		user: userWithoutPassword,
	};
};

export const authService = {
	registerUser,
	loginUser,
	getMe,
	refreshToken,
	googleLogin
};
