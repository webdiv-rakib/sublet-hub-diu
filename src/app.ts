import httpStatus from "http-status";
import cookieParser from "cookie-parser";
import express, {
	type NextFunction,
	type Application,
	type Request,
	type Response,
} from "express";
import cors from "cors";
import config from "./config";
import { globalErrorHandler } from "./middlewares/globalErrorHandler";
import { notFound } from "./middlewares/notFound";
import { authRoutes } from "./modules/auth/auth.route";
import { userRoutes } from "./modules/user/user.route";
import { adminRoutes } from "./modules/admin/admin.route";
import { landlordRoutes } from "./modules/landlord/landlord.route";
import { listingRoutes } from "./modules/listing/listing.route";
import { reviewRoutes } from "./modules/review/review.route";
import { wishlistRoutes } from "./modules/wishlist/wishlist.route";

const app: Application = express();

// middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
	cors({
		origin: config.frontend_url,
		credentials: true,
	}),
);

app.get("/", (req: Request, res: Response) => {
	const uptimeSeconds = Math.floor(process.uptime());
	const hours = Math.floor(uptimeSeconds / 3600);
	const minutes = Math.floor((uptimeSeconds % 3600) / 60);
	const seconds = uptimeSeconds % 60;
	const formattedUptime = `${hours}h ${minutes}m ${seconds}s`;

	res.status(200).send(`
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>SubletHub API — DIU Housing & Roommate Rental Hub</title>
        <style>
          * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            background: radial-gradient(circle at top right, #0f172a, #020617);
            color: #f8fafc;
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 24px;
          }
          .card {
            max-width: 640px;
            width: 100%;
            background: rgba(15, 23, 42, 0.85);
            border: 1px solid rgba(148, 163, 184, 0.16);
            border-radius: 20px;
            padding: 36px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.6);
            backdrop-filter: blur(12px);
          }
          .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background: rgba(16, 185, 129, 0.12);
            color: #34d399;
            border: 1px solid rgba(16, 185, 129, 0.3);
            padding: 6px 14px;
            border-radius: 9999px;
            font-size: 13px;
            font-weight: 600;
            margin-bottom: 20px;
          }
          .dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: #10b981;
            box-shadow: 0 0 10px #10b981;
          }
          h1 {
            font-size: 28px;
            font-weight: 700;
            letter-spacing: -0.02em;
            margin-bottom: 10px;
            background: linear-gradient(to right, #ffffff, #94a3b8);
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
          }
          .subtitle {
            color: #94a3b8;
            font-size: 15px;
            line-height: 1.6;
            margin-bottom: 28px;
          }
          .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
            gap: 14px;
            margin-bottom: 28px;
          }
          .stat {
            background: rgba(30, 41, 59, 0.6);
            border: 1px solid rgba(148, 163, 184, 0.1);
            border-radius: 12px;
            padding: 14px 16px;
          }
          .stat-label {
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #64748b;
            margin-bottom: 4px;
          }
          .stat-value {
            font-size: 15px;
            font-weight: 600;
            color: #e2e8f0;
          }
          .endpoints {
            background: rgba(2, 6, 23, 0.6);
            border: 1px solid rgba(148, 163, 184, 0.12);
            border-radius: 12px;
            padding: 16px 18px;
            margin-bottom: 24px;
          }
          .endpoints-title {
            font-size: 12px;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #64748b;
            margin-bottom: 12px;
          }
          .endpoint-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 7px 0;
            border-bottom: 1px solid rgba(148, 163, 184, 0.08);
            font-size: 13.5px;
          }
          .endpoint-row:last-child {
            border-bottom: none;
          }
          code {
            font-family: "Fira Code", Consolas, monospace;
            color: #38bdf8;
            background: rgba(56, 189, 248, 0.1);
            padding: 2px 8px;
            border-radius: 6px;
          }
          .footer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 8px;
            font-size: 13px;
            color: #64748b;
            padding-top: 16px;
            border-top: 1px solid rgba(148, 163, 184, 0.1);
          }
        </style>
      </head>
      <body>
        <main class="card">
          <div class="badge">
            <span class="dot"></span>
            API Operational
          </div>
          <h1>DIU Sublet Hub — Backend API</h1>
          <p class="subtitle">
            Verified student housing sublet, shared seat, and roommate rental platform around Daffodil International University (Ashulia, Dhaka).
          </p>

          <div class="grid">
            <div class="stat">
              <div class="stat-label">Version</div>
              <div class="stat-value">v1.0.0</div>
            </div>
            <div class="stat">
              <div class="stat-label">Environment</div>
              <div class="stat-value">${process.env.NODE_ENV || "development"}</div>
            </div>
            <div class="stat">
              <div class="stat-label">Server Uptime</div>
              <div class="stat-value">${formattedUptime}</div>
            </div>
          </div>

          <div class="endpoints">
            <div class="endpoints-title">Core API Modules</div>
            <div class="endpoint-row">
              <span>Authentication &amp; Profile</span>
              <code>/api/v1/auth</code>
            </div>
            <div class="endpoint-row">
              <span>Public Property Listings</span>
              <code>/api/v1/listings</code>
            </div>
            <div class="endpoint-row">
              <span>Landlord Management</span>
              <code>/api/v1/landlords</code>
            </div>
            <div class="endpoint-row">
              <span>Admin Moderation</span>
              <code>/api/v1/admin</code>
            </div>
          </div>

          <div class="footer">
            <span>Base URL: <code>/api/v1</code></span>
            <span>${new Date().toUTCString()}</span>
          </div>
        </main>
      </body>
    </html>
  `);
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/user", userRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/landlord", landlordRoutes);
app.use("/api/v1/listings", listingRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/wishlists", wishlistRoutes);

// app.get("/test", async (req: Request, res: Response, next: NextFunction) => {
// 	try {
// 		await redisClient.set("forgot-password-otp:user-1@gmail.com", "123456", {
// 			expiration: {
// 				type: "EX",
// 				value: 60,
// 			},
// 		});

// 		res.status(httpStatus.OK).json({
// 			success: true,
// 			message: "Welcome to DIU-Sublet-Hub",
// 			data: null,
// 		});
// 	} catch (error) {
// 		console.log(error);
// 		next(error);
// 	}
// });

app.use(globalErrorHandler);
app.use(notFound);

// initial setup complete.

export default app;
