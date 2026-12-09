import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";

const createToken = (
	payload: JwtPayload,
	secret: string,
	expiresIn: SignOptions["expiresIn"],
) => {
	return jwt.sign(payload, secret, { expiresIn });
};

const verifyToken = (token: string, secret: string) => {
	try {
		const verifiedToken = jwt.verify(token, secret);
		return {
			success: true,
			data: verifiedToken,
		};
	} catch (error: unknown) {
		const message =
			error instanceof Error ? error.message : "Invalid or expired token";
		return {
			success: false,
			error: message,
		};
	}
};

export const jwtUtils = {
	createToken,
	verifyToken,
};
