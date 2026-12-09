import { createClient } from "redis";
import config from "../config";

export const redisClient = createClient({
	username: config.redis_user,
	password: config.redis_password,
	socket: {
		host: config.redis_host,
		port: Number(config.redis_port),
	},
});

redisClient.on("error", (err) => {
	console.error("Redis Client Error:", err);
});

let connectPromise: Promise<void> | null = null;

/**
 * Lazily connects the Redis client once, preventing concurrent connection races in serverless environments.
 */
export const ensureRedisConnected = async () => {
	if (redisClient.isOpen) return;
	if (!connectPromise) {
		connectPromise = redisClient
			.connect()
			.then(() => undefined)
			.finally(() => {
				connectPromise = null;
			});
	}
	await connectPromise;
};
