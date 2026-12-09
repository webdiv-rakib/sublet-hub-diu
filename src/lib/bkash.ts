import httpStatus from "http-status";
import config from "../config";
import { AppError } from "../utils/AppError";
import { ensureRedisConnected, redisClient } from "./redis";

export const getBkashIdToken = async () => {
	try {
		await ensureRedisConnected();

		const IdTokenKey = "bkash:idToken";
		const RefreshTokenKey = "bkash:refreshToken";

		const bkashIdToken = await redisClient.get(IdTokenKey);
		const bkashIdTTL = await redisClient.ttl(IdTokenKey);
		const bkashRefreshToken = await redisClient.get(RefreshTokenKey);
		const bkashRefreshTokenTTL = await redisClient.ttl(RefreshTokenKey);

		if (bkashIdToken && bkashIdTTL > 600) {
			return bkashIdToken;
		}

		// Try refresh token if idToken is missing/expiring and refresh token is valid
		if (
			(bkashIdTTL <= 600 || !bkashIdToken) &&
			bkashRefreshToken &&
			bkashRefreshTokenTTL > 600
		) {
			try {
				const refreshTokenResponse = await fetch(
					`${config.bkash_base_url}/tokenized-checkout/auth/refresh-token`,
					{
						method: "POST",
						headers: {
							"Content-Type": "application/json",
							username: config.bkash_username,
							password: config.bkash_password,
						},
						body: JSON.stringify({
							app_key: config.bkash_app_key,
							app_secret: config.bkash_app_secret,
							refresh_token: bkashRefreshToken,
						}),
					},
				);

				if (refreshTokenResponse.ok) {
					const bkashRefreshTokenResult = await refreshTokenResponse.json();
					if (bkashRefreshTokenResult?.id_token) {
						const refreshedIdToken = bkashRefreshTokenResult.id_token as string;
						await redisClient.set(IdTokenKey, refreshedIdToken, {
							expiration: {
								type: "EX",
								value: 60 * 60,
							},
						});
						return refreshedIdToken;
					}
				}
				console.warn(
					"bKash refresh-token failed or lacked id_token; falling back to grant-token",
				);
			} catch (refreshError) {
				console.warn(
					"bKash refresh-token request errored; falling back to grant-token:",
					refreshError,
				);
			}
		}

		const response = await fetch(
			`${config.bkash_base_url}/tokenized-checkout/auth/grant-token`,
			{
				method: "POST",
				headers: {
					"Content-Type": "application/json",
					username: config.bkash_username,
					password: config.bkash_password,
				},
				body: JSON.stringify({
					app_key: config.bkash_app_key,
					app_secret: config.bkash_app_secret,
				}),
			},
		);

		const result = await response.json().catch(() => null);

		if (!response.ok || !result?.id_token || !result?.refresh_token) {
			throw new AppError(
				httpStatus.BAD_GATEWAY,
				result?.statusMessage || "bKash access token grant failed",
			);
		}

		await redisClient.set(IdTokenKey, result.id_token, {
			expiration: {
				type: "EX",
				value: 60 * 60, // 1 hour
			},
		});

		await redisClient.set(RefreshTokenKey, result.refresh_token, {
			expiration: {
				type: "EX",
				value: 60 * 60 * 24 * 28, // 28 days
			},
		});

		return result.id_token as string;
	} catch (error: unknown) {
		if (error instanceof AppError) {
			throw error;
		}
		const message =
			error instanceof Error ? error.message : "bKash authentication failed";
		throw new AppError(httpStatus.BAD_GATEWAY, message);
	}
};
