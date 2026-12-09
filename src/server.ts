import "dotenv/config";
import app from "./app";
import config from "./config";
import { transporter } from "./lib/nodeMailer";
import { prisma } from "./lib/prisma";
import { ensureRedisConnected } from "./lib/redis";
import { seedUsers } from "./utils/seed";

async function main() {
	try {
		await prisma.$connect();
		console.log("Connected to the database successfully");

		await ensureRedisConnected();
		console.log("Redis Connected Successfully");

		try {
			await transporter.verify();
			console.log("Nodemailer Connected Successfully");
		} catch (smtpError) {
			console.warn("Nodemailer verification failed (non-fatal):", smtpError);
		}

		await seedUsers();

		app.listen(config.port, () => {
			console.log(`Server is running on port:${config.port}`);
		});
	} catch (error) {
		console.log("Error starting the server:", error);
		await prisma.$disconnect();
		process.exit(1);
	}
}

if (!process.env.VERCEL) {
	main();
}

export default app;
