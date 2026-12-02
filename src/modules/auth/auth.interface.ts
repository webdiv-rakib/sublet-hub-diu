import type { Role } from "../../../generated/prisma/enums";

export interface ILoginUserPayload {
	email: string;
	password: string;
}

export interface IRegisterUserPayload {
	name: string;
	email: string;
	password: string;
	role?: "TENANT" | "LANDLORD";
	phoneNumber?: string;
	gender?: "MALE" | "FEMALE" | "OTHER";
	occupation?: string;
}

export interface IRequestUser {
	userId: string;
	email: string;
	name: string;
	role: Role;
}

export interface IGoogleLoginPayload {
	idToken: string;
}

export interface IForgotPassword {
	email: string;
}
export interface IResetPassword {
	email: string;
	newPassword: string;
	otp: string;
}

export interface IVerifyEmailPayload {
	email: string;
	otp: string;
}

export interface IResendVerificationPayload {
	email: string;
}

export interface IChangePasswordPayload {
	oldPassword: string;
	newPassword: string;
}
