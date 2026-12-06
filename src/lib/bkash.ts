import config from "../config";
import { redisClient } from "./redis";

export const getBkashIdToken = async () => {
    try {
        const IdTokenKey = "bkash:idToken";
        const RefreshTokenKey = "bkash:refreshToken";

        let bkashIdToken = await redisClient.get(IdTokenKey);
        const bkashIdTTL = await redisClient.ttl(IdTokenKey);
        const bkashRefreshToken = await redisClient.get(RefreshTokenKey);
        const bkashRefreshTokenTTL = await redisClient.ttl(RefreshTokenKey);

        console.log({
            bkashIdToken,
            bkashIdTTL,
            bkashRefreshToken,
            bkashRefreshTokenTTL,
        });

        // bkash id token remaining time less than equal 10 minutes or bkashIdToken is expired
        // bkash refresh token must exist and remaining time is more than 10 minutes
        if (
            (bkashIdTTL <= 600 || !bkashIdToken) &&
            bkashRefreshToken &&
            bkashRefreshTokenTTL > 600
        ) {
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
            if (!refreshTokenResponse.ok) {
                throw new Error("Bkash Access Token Grant Failed");
            }
            const bkashRefreshTokenResult = await refreshTokenResponse.json();
            bkashIdToken = bkashRefreshTokenResult.id_token as string;
            await redisClient.set(IdTokenKey, bkashIdToken, {
                expiration: {
                    type: "EX",
                    value: 60 * 60,
                },
            });
            return bkashIdToken;
        }

        if (bkashIdToken && bkashIdTTL > 600) {
            return bkashIdToken;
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

        if (!response.ok) {
            throw new Error("Bkash Access Token Grant Failed");
        }
        const result = await response.json();

        // bkash id token set
        await redisClient.set(IdTokenKey, result.id_token, {
            expiration: {
                type: "EX",
                value: 60 * 60, // 1 hour
            },
        });

        // bkash refreshToken set
        await redisClient.set(RefreshTokenKey, result.refresh_token, {
            expiration: {
                type: "EX",
                value: 60 * 60 * 24 * 28, // 28 days
            },
        });

        bkashIdToken = result.id_token;

        return bkashIdToken;
    } catch (error: any) {
        throw new Error(error.message);
    }
};