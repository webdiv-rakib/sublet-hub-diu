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
import { getBkashIdToken } from "./lib/bkash";
import { appointmentRoutes} from "./modules/payment/payment.route";
import { paymentRoutes } from "./modules/payment-main/payment-main.route";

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

app.get("/", (_req: Request, res: Response) => {
  const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>SubletHub API — Direct-Contact Housing & Roommate Platform</title>
  <style>
    :root {
      --bg: #0f172a;
      --surface: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --get: #22c55e;
      --post: #3b82f6;
      --patch: #f59e0b;
      --delete: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 2rem 1rem;
    }
    .container { max-width: 1050px; margin: 0 auto; }
    header {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.75rem;
      margin-bottom: 2rem;
    }
    header h1 { font-size: 1.75rem; color: var(--accent); margin-bottom: 0.4rem; }
    header p { color: var(--muted); font-size: 0.95rem; }
    .badge-row { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-top: 1rem; }
    .pill {
      background: #0f172a;
      border: 1px solid var(--border);
      padding: 0.25rem 0.75rem;
      border-radius: 999px;
      font-size: 0.8rem;
      color: var(--text);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(460px, 1fr));
      gap: 1.25rem;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.25rem;
    }
    .card h2 {
      font-size: 1.1rem;
      margin-bottom: 0.85rem;
      padding-bottom: 0.5rem;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .base-path { font-size: 0.8rem; color: var(--accent); font-family: monospace; }
    ul { list-style: none; }
    li {
      display: flex;
      align-items: baseline;
      gap: 0.6rem;
      padding: 0.45rem 0;
      border-bottom: 1px solid rgba(51, 65, 85, 0.5);
      font-size: 0.88rem;
    }
    li:last-child { border-bottom: none; }
    .method {
      font-family: monospace;
      font-weight: 700;
      font-size: 0.72rem;
      padding: 0.15rem 0.45rem;
      border-radius: 4px;
      min-width: 54px;
      text-align: center;
      color: #0f172a;
    }
    .GET { background: var(--get); }
    .POST { background: var(--post); color: #fff; }
    .PATCH { background: var(--patch); }
    .DELETE { background: var(--delete); color: #fff; }
    .path { font-family: monospace; color: #e2e8f0; }
    .desc { color: var(--muted); margin-left: auto; text-align: right; font-size: 0.8rem; }
    footer {
      text-align: center;
      color: var(--muted);
      font-size: 0.85rem;
      margin-top: 2rem;
    }
    @media (max-width: 520px) {
      .grid { grid-template-columns: 1fr; }
      li { flex-wrap: wrap; }
      .desc { margin-left: 0; text-align: left; width: 100%; }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>SubletHub REST API</h1>
      <p>Direct-contact housing sublet &amp; roommate finder backend — verified listings, direct landlord contact disclosure, tenant reviews, and wishlist management.</p>
      <div class="badge-row">
        <span class="pill">Status: Operational</span>
        <span class="pill">Base URL: /api/v1</span>
        <span class="pill">Stack: Express &bull; TypeScript &bull; Prisma &bull; PostgreSQL</span>
      </div>
    </header>

    <div class="grid">
      <div class="card">
        <h2>1. Authentication <span class="base-path">/api/v1/auth</span></h2>
        <ul>
          <li><span class="method POST">POST</span><span class="path">/register</span><span class="desc">Register user</span></li>
          <li><span class="method POST">POST</span><span class="path">/login</span><span class="desc">Login &amp; issue JWT</span></li>
          <li><span class="method POST">POST</span><span class="path">/google-login</span><span class="desc">Google OAuth login</span></li>
          <li><span class="method GET">GET</span><span class="path">/me</span><span class="desc">Current session user</span></li>
          <li><span class="method POST">POST</span><span class="path">/refresh-token</span><span class="desc">Refresh access token</span></li>
          <li><span class="method POST">POST</span><span class="path">/verify-email</span><span class="desc">Verify email OTP</span></li>
          <li><span class="method POST">POST</span><span class="path">/resend-verification-otp</span><span class="desc">Resend OTP</span></li>
          <li><span class="method POST">POST</span><span class="path">/forgot-password</span><span class="desc">Request reset OTP</span></li>
          <li><span class="method POST">POST</span><span class="path">/reset-password</span><span class="desc">Reset password</span></li>
          <li><span class="method POST">POST</span><span class="path">/change-password</span><span class="desc">Change password</span></li>
          <li><span class="method POST">POST</span><span class="path">/logout</span><span class="desc">Clear auth cookies</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>2. User Profile <span class="base-path">/api/v1/user</span></h2>
        <ul>
          <li><span class="method GET">GET</span><span class="path">/my-profile</span><span class="desc">Full user + profile</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/update-my-profile</span><span class="desc">Update phone, bio, occupation</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/profile-image</span><span class="desc">Upload avatar</span></li>
          <li><span class="method DELETE">DELETE</span><span class="path">/profile-image</span><span class="desc">Remove avatar</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>3. Public Listings <span class="base-path">/api/v1/listings</span></h2>
        <ul>
          <li><span class="method GET">GET</span><span class="path">/</span><span class="desc">Search &amp; filter available</span></li>
          <li><span class="method GET">GET</span><span class="path">/landlord/:landlordId</span><span class="desc">Landlord public listings</span></li>
          <li><span class="method GET">GET</span><span class="path">/:listingId</span><span class="desc">Details, contact &amp; isSaved</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>4. Landlord Portal <span class="base-path">/api/v1/landlord</span></h2>
        <ul>
          <li><span class="method POST">POST</span><span class="path">/listings</span><span class="desc">Create listing (max 5 imgs)</span></li>
          <li><span class="method GET">GET</span><span class="path">/listings</span><span class="desc">My posted listings</span></li>
          <li><span class="method GET">GET</span><span class="path">/listings/:listingId</span><span class="desc">Single own listing</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/listings/:listingId</span><span class="desc">Update listing details</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/listings/:listingId/images</span><span class="desc">Replace listing images</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/listings/:listingId/status</span><span class="desc">Toggle AVAILABLE / OCCUPIED</span></li>
          <li><span class="method DELETE">DELETE</span><span class="path">/listings/:listingId</span><span class="desc">Delete own listing</span></li>
          <li><span class="method GET">GET</span><span class="path">/dashboard-stats</span><span class="desc">Landlord metrics</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>5. Reviews <span class="base-path">/api/v1/reviews</span></h2>
        <ul>
          <li><span class="method POST">POST</span><span class="path">/</span><span class="desc">Submit rating (Tenant)</span></li>
          <li><span class="method GET">GET</span><span class="path">/listing/:listingId</span><span class="desc">Public listing reviews</span></li>
          <li><span class="method GET">GET</span><span class="path">/my-reviews</span><span class="desc">Tenant's own reviews</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/:reviewId</span><span class="desc">Edit own review</span></li>
          <li><span class="method DELETE">DELETE</span><span class="path">/:reviewId</span><span class="desc">Delete review (Tenant/Admin)</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>6. Wishlists <span class="base-path">/api/v1/wishlists</span></h2>
        <ul>
          <li><span class="method POST">POST</span><span class="path">/toggle</span><span class="desc">Save or unsave listing</span></li>
          <li><span class="method GET">GET</span><span class="path">/my-wishlist</span><span class="desc">Tenant saved listings</span></li>
          <li><span class="method DELETE">DELETE</span><span class="path">/:listingId</span><span class="desc">Remove from wishlist</span></li>
        </ul>
      </div>

      <div class="card">
        <h2>7. Admin Moderation <span class="base-path">/api/v1/admin</span></h2>
        <ul>
          <li><span class="method GET">GET</span><span class="path">/dashboard-stats</span><span class="desc">Platform-wide counts</span></li>
          <li><span class="method GET">GET</span><span class="path">/users</span><span class="desc">Filter &amp; list all users</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/users/:userId/status</span><span class="desc">ACTIVE / BLOCKED toggle</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/users/:userId/verify-identity</span><span class="desc">Verify user identity</span></li>
          <li><span class="method GET">GET</span><span class="path">/listings</span><span class="desc">All listings (incl. pending)</span></li>
          <li><span class="method PATCH">PATCH</span><span class="path">/listings/:listingId/verify</span><span class="desc">Approve or block listing</span></li>
          <li><span class="method DELETE">DELETE</span><span class="path">/listings/:listingId</span><span class="desc">Permanent delete + media</span></li>
        </ul>
      </div>
    </div>

    <footer>SubletHub Backend API &bull; Direct-Contact Rental Architecture</footer>
  </div>
</body>
</html>
`;

  res.status(200).type("html").send(htmlContent);
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/user", userRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/landlord", landlordRoutes);
app.use("/api/v1/listings", listingRoutes);
app.use("/api/v1/reviews", reviewRoutes);
app.use("/api/v1/wishlists", wishlistRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use('/api/v1/appointment', appointmentRoutes);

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

app.get("/test", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const grandIdTokenResult = await getBkashIdToken();
    console.log(grandIdTokenResult);
    res.status(httpStatus.OK).json({
      success: true,
      message: "Welcome to Healthcare Management System",
      data: null,
    });
  } catch (error) {
    console.log(error);
    next(error);
  }
});

app.use(globalErrorHandler);
app.use(notFound);

// initial setup complete.

export default app;
