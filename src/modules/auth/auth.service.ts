import httpStatus from "http-status";
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import type {
	IChangePasswordPayload,
	IForgotPassword,
	IGoogleLoginPayload,
	ILoginUserPayload,
	IRegisterUserPayload,
	IRequestUser,
	IResendVerificationPayload,
	IResetPassword,
	IVerifyEmailPayload,
} from "./auth.interface";
import config from "../../config";
import {
	AuthProvider,
	Role,
	UserStatus,
} from "../../../generated/prisma/enums";
import { jwtUtils } from "../../utils/jwt";
import type { JwtPayload, SignOptions } from "jsonwebtoken";
import { AppError } from "../../utils/AppError";
import type { TokenPayload } from "google-auth-library";
import { googleClient } from "../../lib/googleAuth";
import crypto from "crypto";
import { redisClient } from "../../lib/redis";
import { transporter } from "../../lib/nodeMailer";
import path from "path";
import ejs from "ejs";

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

	const otp = crypto.randomInt(100000, 1000000).toString();
	const key = `pending-registration:${email}`;

	const pendingData = {
		name,
		email,
		password: hashedPassword,
		role: role || Role.TENANT,
		phoneNumber: phoneNumber || null,
		gender: gender || null,
		occupation: occupation || null,
		otp,
	};

	await redisClient.set(key, JSON.stringify(pendingData), {
		expiration: {
			type: "EX",
			value: 5 * 60, // ৫ মিনিট মেয়াদ
		},
	});

	try {
		const templatePath = path.join(
			process.cwd(),
			"src/templates/verify-email.ejs",
		);

		const html = await ejs.renderFile(templatePath, {
			name,
			OTP: otp,
		});

		await transporter.sendMail({
			from: `"SubletHub" <${config.smtp_sender}>`,
			to: email,
			subject: "SubletHub — Verify Your Email Address",
			text: `Hi ${name}, your SubletHub email verification code is ${otp}. It expires in 5 minutes.`,
			html,
		});
	} catch (emailError) {
		await redisClient.del(key);
		console.log("Failed to send verification email:", emailError);
		throw new AppError(
			httpStatus.INTERNAL_SERVER_ERROR,
			"Failed to send verification email. Please try again.",
		);
	}

	if (config.node_env === "development") {
		console.log(`[DEV] Registration OTP for ${email}: ${otp}`);
	}

	return {
		email,
		message:
			"Verification OTP sent to your email. Please verify within 5 minutes.",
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
		console.log("Google ID Token verification error:", error);
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			"Invalid or expired Google ID token",
		);
	}

	if (!googleIdTokenPayload) {
		throw new AppError(
			httpStatus.UNAUTHORIZED,
			"Invalid or expired Google ID token",
		);
	}

	if (!googleIdTokenPayload.email) {
		throw new AppError(httpStatus.BAD_REQUEST, "Google email not found");
	}

	if (!googleIdTokenPayload.name) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Google account user name not found",
		);
	}

	const email = googleIdTokenPayload.email.trim().toLowerCase();
	let isNewUser = false;

	// Check by unique email first so existing accounts link cleanly without P2002 errors
	let user = await prisma.user.findUnique({
		where: { email },
		include: { profile: true },
	});

	if (user) {
		if (user.status === UserStatus.BLOCKED) {
			throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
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
		isNewUser = true;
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
		config.jwt_access_expires_in as SignOptions,
	);
	const refreshToken = jwtUtils.createToken(
		jwtPayload,
		config.jwt_refresh_secret,
		config.jwt_refresh_expires_in as SignOptions,
	);

	// Send welcome or sign-in notification email
	try {
		const templatePath = path.join(
			process.cwd(),
			"src/templates/google-login.ejs",
		);

		const html = await ejs.renderFile(templatePath, {
			name: user.name,
			email: user.email,
			isNewUser,
			loginTime: new Date().toLocaleString("en-US", {
				dateStyle: "medium",
				timeStyle: "short",
			}),
		});

		await transporter.sendMail({
			from: `"SubletHub" <${config.smtp_sender}>`,
			to: user.email,
			subject: isNewUser
				? "Welcome to SubletHub — Account Created via Google"
				: "SubletHub — New Google Sign-In Alert",
			text: isNewUser
				? `Hi ${user.name}, welcome to SubletHub! Your account (${user.email}) is ready.`
				: `Hi ${user.name}, we noticed a new sign-in to your SubletHub account (${user.email}) via Google.`,
			html,
		});
	} catch (emailError) {
		console.log("Google login email notification failed:", emailError);
	}

	const { password: _, ...userWithoutPassword } = user;

	return {
		accessToken,
		refreshToken,
		user: userWithoutPassword,
	};
};

const forgotPassword = async (payload: IForgotPassword) => {
	const email = payload.email.trim().toLowerCase();

	const isUserExist = await prisma.user.findUnique({
		where: { email },
	});

	if (!isUserExist) {
		throw new AppError(httpStatus.NOT_FOUND, "No user found with this email");
	}

	if (isUserExist.status === UserStatus.BLOCKED) {
		throw new AppError(httpStatus.FORBIDDEN, "This user account is blocked");
	}

	if (
		isUserExist.authProvider === AuthProvider.GOOGLE &&
		!isUserExist.password
	) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"This account uses Google Sign-In and does not have a password to reset",
		);
	}

	const otp = crypto.randomInt(100000, 1000000).toString();
	const key = `forgot-password-otp:${isUserExist.email}`;

	await redisClient.set(key, otp, {
		expiration: {
			type: "EX",
			value: 5 * 60, // 5 minutes
		},
	});

	try {
		const templatePath = path.join(
			process.cwd(),
			"src/templates/forgot-password.ejs",
		);

		const html = await ejs.renderFile(templatePath, {
			name: isUserExist.name,
			OTP: otp,
		});

		await transporter.sendMail({
			from: `"SubletHub" <${config.smtp_sender}>`,
			to: isUserExist.email,
			subject: "SubletHub — Password Reset OTP",
			text: `Hi ${isUserExist.name}, your SubletHub password reset OTP is ${otp}. It expires in 5 minutes.`,
			html,
		});
	} catch (error) {
		await redisClient.del(key);
		throw new AppError(
			httpStatus.INTERNAL_SERVER_ERROR,
			"Failed to send password reset email. Please try again later.",
		);
	}

	if (config.node_env === "development") {
		console.log(`[DEV] Password Reset OTP for ${isUserExist.email}: ${otp}`);
	}

	return config.node_env === "development" ? { otp } : null;
};

const resetPassword = async (payload: IResetPassword) => {
	const email = payload.email.trim().toLowerCase();
	const { otp, newPassword } = payload;

	const isUserExist = await prisma.user.findUnique({
		where: { email },
	});

	if (!isUserExist) {
		throw new AppError(httpStatus.NOT_FOUND, "No user found with this email");
	}

	if (isUserExist.status === UserStatus.BLOCKED) {
		throw new AppError(httpStatus.FORBIDDEN, "This user account is blocked");
	}

	if (
		isUserExist.authProvider === AuthProvider.GOOGLE &&
		!isUserExist.password
	) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"This account uses Google Sign-In and does not have a password to reset",
		);
	}

	const key = `forgot-password-otp:${isUserExist.email}`;
	const redisOtp = await redisClient.get(key);

	if (!redisOtp) {
		throw new AppError(httpStatus.BAD_REQUEST, "OTP has expired or is invalid");
	}

	if (redisOtp !== otp) {
		throw new AppError(httpStatus.BAD_REQUEST, "OTP does not match");
	}

	const hashedNewPassword = await bcrypt.hash(
		newPassword,
		Number(config.bcrypt_salt_rounds),
	);

	await prisma.user.update({
		where: { email: isUserExist.email },
		data: {
			password: hashedNewPassword,
			passwordChangedAt: new Date(),
		},
	});

	await redisClient.del(key);

	const templatePath = path.join(
		process.cwd(),
		"src/templates/reset-password.ejs",
	);

	const html = await ejs.renderFile(templatePath, {
		name: isUserExist.name,
		updatedAt: new Date().toLocaleString("en-US", {
			dateStyle: "medium",
			timeStyle: "short",
		}),
	});

	await transporter.sendMail({
		from: `"SubletHub" <${config.smtp_sender}>`,
		to: isUserExist.email,
		subject: "SubletHub — Your Password Was Changed",
		text: `Hi ${isUserExist.name}, your SubletHub account password has been changed successfully.`,
		html,
	});
};

const sendVerificationOtpEmail = async (email: string, name: string) => {
	const otp = crypto.randomInt(100000, 1000000).toString();
	const key = `verify-email-otp:${email}`;

	await redisClient.set(key, otp, {
		expiration: {
			type: "EX",
			value: 5 * 60, // ৫ মিনিট মেয়াদ
		},
	});

	const templatePath = path.join(
		process.cwd(),
		"src/templates/verify-email.ejs",
	);

	const html = await ejs.renderFile(templatePath, {
		name,
		OTP: otp,
	});

	await transporter.sendMail({
		from: `"SubletHub" <${config.smtp_sender}>`,
		to: email,
		subject: "SubletHub — Verify Your Email Address",
		text: `Hi ${name}, your SubletHub email verification code is ${otp}. It expires in 5 minutes.`,
		html,
	});

	if (config.node_env === "development") {
		console.log(`[DEV] Email Verification OTP for ${email}: ${otp}`);
	}
};

const verifyEmail = async (payload: IVerifyEmailPayload) => {
	const email = payload.email.trim().toLowerCase();
	const { otp } = payload;

	const isUserExists = await prisma.user.findUnique({
		where: { email },
	});

	if (isUserExists) {
		throw new AppError(httpStatus.BAD_REQUEST, "Email is already verified");
	}

	const key = `pending-registration:${email}`;
	const rawPendingData = await redisClient.get(key);

	if (!rawPendingData) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Registration session expired or invalid. Please register again.",
		);
	}

	const pendingData = JSON.parse(rawPendingData);

	if (pendingData.otp !== otp) {
		throw new AppError(httpStatus.BAD_REQUEST, "Invalid verification OTP");
	}

	const createdUser = await prisma.user.create({
		data: {
			name: pendingData.name,
			email: pendingData.email,
			password: pendingData.password,
			role: pendingData.role,
			status: UserStatus.ACTIVE,
			isEmailVerified: true,
			profile: {
				create: {
					...(pendingData.phoneNumber && {
						phoneNumber: pendingData.phoneNumber,
					}),
					...(pendingData.gender && { gender: pendingData.gender }),
					...(pendingData.occupation && { occupation: pendingData.occupation }),
				},
			},
		},
		omit: { password: true },
		include: { profile: true },
	});

	await redisClient.del(key);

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

	try {
		const templatePath = path.join(
			process.cwd(),
			"src/templates/email-verified.ejs",
		);

		const html = await ejs.renderFile(templatePath, {
			name: user.name,
			email: user.email,
			verifiedAt: new Date().toLocaleString("en-US", {
				dateStyle: "medium",
				timeStyle: "short",
			}),
		});

		await transporter.sendMail({
			from: `"SubletHub" <${config.smtp_sender}>`,
			to: user.email,
			subject: "SubletHub — Email Verified Successfully",
			text: `Congratulations ${user.name}! Your SubletHub email (${user.email}) has been verified successfully.`,
			html,
		});
	} catch (emailError) {
		console.log("Email verification confirmation failed:", emailError);
	}

	return {
		user,
		profile,
		accessToken,
		refreshToken,
	};
};

const resendVerificationOtp = async (payload: IResendVerificationPayload) => {
	const email = payload.email.trim().toLowerCase();

	const isUserExists = await prisma.user.findUnique({
		where: { email },
	});

	if (isUserExists) {
		throw new AppError(httpStatus.BAD_REQUEST, "Email is already verified");
	}

	const key = `pending-registration:${email}`;
	const rawPendingData = await redisClient.get(key);

	if (!rawPendingData) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Registration session expired. Please register again.",
		);
	}

	const pendingData = JSON.parse(rawPendingData);
	const newOtp = crypto.randomInt(100000, 1000000).toString();
	pendingData.otp = newOtp;

	await redisClient.set(key, JSON.stringify(pendingData), {
		expiration: {
			type: "EX",
			value: 5 * 60, // আবার ৫ মিনিট সময় পাবে
		},
	});

	const templatePath = path.join(
		process.cwd(),
		"src/templates/verify-email.ejs",
	);

	const html = await ejs.renderFile(templatePath, {
		name: pendingData.name,
		OTP: newOtp,
	});

	await transporter.sendMail({
		from: `"SubletHub" <${config.smtp_sender}>`,
		to: email,
		subject: "SubletHub — Your New Verification Code",
		text: `Hi ${pendingData.name}, your new SubletHub verification code is ${newOtp}. It expires in 5 minutes.`,
		html,
	});

	if (config.node_env === "development") {
		console.log(`[DEV] Resent Registration OTP for ${email}: ${newOtp}`);
	}
};

const changePassword = async (
	userId: string,
	payload: IChangePasswordPayload,
) => {
	const { oldPassword, newPassword } = payload;

	const user = await prisma.user.findUnique({
		where: { id: userId },
	});

	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, "User not found");
	}

	if (user.status === UserStatus.BLOCKED) {
		throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
	}

	if (user.authProvider === AuthProvider.GOOGLE && !user.password) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"This account uses Google Sign-In and does not have a password to change",
		);
	}

	const isOldPasswordMatched = await bcrypt.compare(
		oldPassword,
		user.password as string,
	);

	if (!isOldPasswordMatched) {
		throw new AppError(httpStatus.UNAUTHORIZED, "Old password is incorrect");
	}

	const hashedNewPassword = await bcrypt.hash(
		newPassword,
		Number(config.bcrypt_salt_rounds),
	);

	await prisma.user.update({
		where: { id: user.id },
		data: {
			password: hashedNewPassword,
			passwordChangedAt: new Date(),
		},
	});

	try {
		const templatePath = path.join(
			process.cwd(),
			"src/templates/change-password.ejs",
		);

		const html = await ejs.renderFile(templatePath, {
			name: user.name,
			email: user.email,
			changedAt: new Date().toLocaleString("en-US", {
				dateStyle: "medium",
				timeStyle: "short",
			}),
		});

		await transporter.sendMail({
			from: `"SubletHub" <${config.smtp_sender}>`,
			to: user.email,
			subject: "SubletHub — Your Password Was Changed",
			text: `Hi ${user.name}, your SubletHub account password (${user.email}) was changed successfully.`,
			html,
		});
	} catch (emailError) {
		console.log("Change password confirmation email failed:", emailError);
	}
};

export const authService = {
	registerUser,
	loginUser,
	getMe,
	refreshToken,
	googleLogin,
	forgotPassword,
	resetPassword,
	verifyEmail,
	resendVerificationOtp,
	changePassword,
};
