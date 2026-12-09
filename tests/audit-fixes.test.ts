import assert from "node:assert/strict";
import fs from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, afterEach, before, describe, it, mock } from "node:test";
import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import {
	ListingStatus,
	PaymentStatus,
	Role,
	UserStatus,
} from "../generated/prisma/enums";
import app from "../src/app";
import config from "../src/config";
import { prisma } from "../src/lib/prisma";
import { transporter } from "../src/lib/nodeMailer";
import { redisClient } from "../src/lib/redis";
import { auth } from "../src/middlewares/auth";
import { globalErrorHandler } from "../src/middlewares/globalErrorHandler";
import { authController } from "../src/modules/auth/auth.controller";
import { authService } from "../src/modules/auth/auth.service";
import { paymentService } from "../src/modules/payment-main/payment-main.service";
import { AppError } from "../src/utils/AppError";
import { jwtUtils } from "../src/utils/jwt";
import { renderTemplate } from "../src/utils/renderTemplate";

const originalNodeEnv = config.node_env;
const originalFrontendUrl = config.frontend_url;
const originalAccessSecret = config.jwt_access_secret;
const originalRefreshSecret = config.jwt_refresh_secret;
const originalBkashBaseUrl = config.bkash_base_url;
const originalBkashAppKey = config.bkash_app_key;

const restoreCallbacks: Array<() => void> = [];

function stubProperty<T extends object, K extends keyof T>(
	target: T,
	key: K,
	replacement: unknown,
) {
	const originalDescriptor = Object.getOwnPropertyDescriptor(target, key);
	Object.defineProperty(target, key, {
		value: replacement,
		configurable: true,
		writable: true,
	});
	restoreCallbacks.push(() => {
		if (originalDescriptor) {
			Object.defineProperty(target, key, originalDescriptor);
		} else {
			delete (target as Record<PropertyKey, unknown>)[key];
		}
	});
}

describe("SubletHub Codebase Audit & Fixes", () => {
	let server: Server;
	let baseUrl: string;

	before(async () => {
		config.jwt_access_secret =
			config.jwt_access_secret || "test_access_secret_123456";
		config.jwt_refresh_secret =
			config.jwt_refresh_secret || "test_refresh_secret_123456";
		config.frontend_url = config.frontend_url || "http://localhost:3000";
		config.bkash_base_url =
			config.bkash_base_url || "https://tokenized.sandbox.bka.sh/v1.2.0-beta";
		config.bkash_app_key = config.bkash_app_key || "test_app_key";

		await new Promise<void>((resolve) => {
			server = app.listen(0, () => {
				const address = server.address() as AddressInfo;
				baseUrl = `http://127.0.0.1:${address.port}`;
				resolve();
			});
		});
	});

	afterEach(() => {
		while (restoreCallbacks.length > 0) {
			const restore = restoreCallbacks.pop();
			restore?.();
		}
		mock.restoreAll();
		config.node_env = originalNodeEnv;
		config.frontend_url = originalFrontendUrl || "http://localhost:3000";
		config.jwt_access_secret =
			originalAccessSecret || "test_access_secret_123456";
		config.jwt_refresh_secret =
			originalRefreshSecret || "test_refresh_secret_123456";
	});

	after(async () => {
		config.bkash_base_url = originalBkashBaseUrl;
		config.bkash_app_key = originalBkashAppKey;
		await new Promise<void>((resolve, reject) => {
			server.close((err) => (err ? reject(err) : resolve()));
		});
	});

	it("exports Express app from built dist/server.js when VERCEL=1 without calling app.listen", async () => {
		const prevVercel = process.env.VERCEL;
		process.env.VERCEL = "1";
		try {
			const distServerPath = path.resolve(process.cwd(), "dist/server.js");
			assert.equal(
				fs.existsSync(distServerPath),
				true,
				"dist/server.js must exist after build",
			);
			const distCjsPath = path.resolve(process.cwd(), "dist/server.cjs");
			assert.equal(
				fs.existsSync(distCjsPath),
				false,
				"dist/server.cjs should not be emitted",
			);
			const mod = await import(`file://${distServerPath}`);
			assert.equal(typeof mod.default, "function");
		} finally {
			if (prevVercel === undefined) {
				delete process.env.VERCEL;
			} else {
				process.env.VERCEL = prevVercel;
			}
		}
	});

	it("copies all 7 EJS templates into dist/templates and renders every template cleanly", async () => {
		const templatesDir = path.resolve(process.cwd(), "dist/templates");
		const expectedTemplates = [
			"boost-payment-receipt.ejs",
			"change-password.ejs",
			"email-verified.ejs",
			"forgot-password.ejs",
			"google-login.ejs",
			"reset-password.ejs",
			"verify-email.ejs",
		];

		for (const file of expectedTemplates) {
			assert.equal(
				fs.existsSync(path.join(templatesDir, file)),
				true,
				`Missing built template: ${file}`,
			);
		}

		const renderedVerify = await renderTemplate("verify-email.ejs", {
			name: "Rakib",
			OTP: "654321",
		});
		assert.match(renderedVerify, /654321/);
		assert.match(renderedVerify, /Rakib/);

		const renderedForgot = await renderTemplate("forgot-password.ejs", {
			name: "Rakib",
			OTP: "112233",
		});
		assert.match(renderedForgot, /112233/);

		const renderedReset = await renderTemplate("reset-password.ejs", {
			name: "Rakib",
			updatedAt: "Today",
		});
		assert.match(renderedReset, /Password Reset Completed/);

		const renderedChange = await renderTemplate("change-password.ejs", {
			name: "Rakib",
			email: "rakib@example.com",
			changedAt: "Today",
		});
		assert.match(renderedChange, /rakib@example\.com/);

		const renderedVerified = await renderTemplate("email-verified.ejs", {
			name: "Rakib",
			email: "rakib@example.com",
			verifiedAt: "Today",
		});
		assert.match(renderedVerified, /Email Address Verified/);

		const renderedGoogle = await renderTemplate("google-login.ejs", {
			name: "Rakib",
			email: "rakib@example.com",
			isNewUser: true,
			loginTime: "Today",
		});
		assert.match(renderedGoogle, /Welcome to SubletHub/);

		const renderedBoost = await renderTemplate("boost-payment-receipt.ejs", {
			landlordName: "Nusrat",
			listingTitle: "Sunny Room",
			listingLocation: "Uttara, Dhaka",
			merchantInvoiceNumber: "INV-123",
			bkashTrxId: "TRX-999",
			durationDays: 7,
			amount: "100",
			paidAt: "Today",
			featuredUntil: "Next Week",
			dashboardUrl: "http://localhost:3000/dashboard/my-listings",
			year: 2026,
		});
		assert.match(renderedBoost, /TRX-999/);
		assert.match(renderedBoost, /Sunny Room/);
	});

	it("attaches an error listener to redisClient so unhandled errors never crash Node", () => {
		assert.ok(redisClient.listenerCount("error") >= 1);
	});

	it("serves root HTML docs, removes /test, and handles 404 routes properly", async () => {
		const rootRes = await fetch(`${baseUrl}/`);
		assert.equal(rootRes.status, 200);
		const rootHtml = await rootRes.text();
		assert.match(rootHtml, /SubletHub REST API/);
		assert.match(rootHtml, /\/api\/v1\/payments/);

		const testRes = await fetch(`${baseUrl}/test`);
		assert.equal(testRes.status, 404);

		const notFoundRes = await fetch(`${baseUrl}/api/v1/non-existent-route`);
		assert.equal(notFoundRes.status, 404);
		const notFoundBody = (await notFoundRes.json()) as { message: string };
		assert.equal(notFoundBody.message, "Route not found");
	});

	it("returns proper HTTP status codes and messages from globalErrorHandler in production", async () => {
		config.node_env = "production";

		const invalidLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ email: "not-an-email", password: "" }),
		});
		assert.equal(invalidLoginRes.status, 400);
		const invalidLoginBody = (await invalidLoginRes.json()) as {
			success: boolean;
			statusCode: number;
			message: string;
			errorSources?: Array<{ path: string; message: string }>;
		};
		assert.equal(invalidLoginBody.success, false);
		assert.equal(invalidLoginBody.statusCode, 400);
		assert.match(invalidLoginBody.message, /Invalid email format/);
		assert.ok(Array.isArray(invalidLoginBody.errorSources));

		const createMockRes = () => {
			let capturedStatus = 0;
			let capturedJson: Record<string, unknown> = {};
			const res = {
				status(code: number) {
					capturedStatus = code;
					return this;
				},
				json(payload: Record<string, unknown>) {
					capturedJson = payload;
					return this;
				},
			} as unknown as Response;
			return {
				res,
				getStatus: () => capturedStatus,
				getJson: () => capturedJson,
			};
		};

		const appErrCapture = createMockRes();
		await globalErrorHandler(
			new AppError(404, "Custom not found"),
			{} as Request,
			appErrCapture.res,
			(() => {}) as NextFunction,
		);
		assert.equal(appErrCapture.getStatus(), 404);
		assert.equal(appErrCapture.getJson().message, "Custom not found");
		assert.equal(appErrCapture.getJson().stack, undefined);

		const multerErrCapture = createMockRes();
		await globalErrorHandler(
			new multer.MulterError("LIMIT_FILE_SIZE"),
			{} as Request,
			multerErrCapture.res,
			(() => {}) as NextFunction,
		);
		assert.equal(multerErrCapture.getStatus(), 400);

		const unexpectedErrCapture = createMockRes();
		await globalErrorHandler(
			new Error("secret internal database crash"),
			{} as Request,
			unexpectedErrCapture.res,
			(() => {}) as NextFunction,
		);
		assert.equal(unexpectedErrCapture.getStatus(), 500);
		assert.equal(unexpectedErrCapture.getJson().message, "Internal Server Error");
		assert.equal(unexpectedErrCapture.getJson().stack, undefined);
	});

	it("authenticates users after name update and rejects tokens issued before passwordChangedAt", async () => {
		const token = jwtUtils.createToken(
			{
				userId: "user-1",
				email: "tenant@example.com",
				name: "Old Name",
				role: Role.TENANT,
			},
			config.jwt_access_secret,
			"1d",
		);

		let currentPasswordChangedAt: Date | null = null;
		stubProperty(prisma, "user", {
			findUnique: async () => ({
				id: "user-1",
				email: "tenant@example.com",
				name: "Updated Name",
				role: Role.TENANT,
				status: UserStatus.ACTIVE,
				passwordChangedAt: currentPasswordChangedAt,
			}),
		});

		const middleware = auth(Role.TENANT);
		const req = {
			cookies: {},
			headers: { authorization: `Bearer ${token}` },
		} as unknown as Request;

		let nextError: unknown = null;
		await middleware(req, {} as Response, (err?: unknown) => {
			nextError = err ?? null;
		});

		assert.equal(nextError, null);
		assert.equal(req.user?.name, "Updated Name");
		assert.equal(req.user?.userId, "user-1");

		currentPasswordChangedAt = new Date(Date.now() + 60_000);
		let rejectedError: unknown = null;
		await middleware(req, {} as Response, (err?: unknown) => {
			rejectedError = err ?? null;
		});
		assert.ok(rejectedError instanceof AppError);
		assert.equal((rejectedError as AppError).statusCode, 401);
	});

	it("sets secure SameSite=None cookies in production, SameSite=Lax in dev, returns user on googleLogin, and strips Bearer in refreshToken", async () => {
		const invokeHandler = async (
			handler: (req: Request, res: Response, next: NextFunction) => unknown,
			req: Partial<Request>,
		) => {
			const cookiesSet: Array<{
				name: string;
				value: string;
				options: Record<string, unknown>;
			}> = [];
			let jsonPayload: Record<string, unknown> = {};
			const res = {
				cookie(name: string, value: string, options: Record<string, unknown>) {
					cookiesSet.push({ name, value, options });
					return this;
				},
				status() {
					return this;
				},
				json(payload: Record<string, unknown>) {
					jsonPayload = payload;
					return this;
				},
			} as unknown as Response;

			let err: unknown = null;
			await handler(req as Request, res, (e?: unknown) => {
				err = e ?? null;
			});
			if (err) throw err;
			return { cookiesSet, jsonPayload };
		};

		mock.method(authService, "loginUser", async () => ({
			accessToken: "acc-1",
			refreshToken: "ref-1",
			user: { id: "u1", email: "a@b.com" } as never,
		}));

		config.node_env = "production";
		const prodLogin = await invokeHandler(authController.loginUser, {
			body: { email: "a@b.com", password: "secret" },
		});
		assert.equal(prodLogin.cookiesSet.length, 2);
		for (const c of prodLogin.cookiesSet) {
			assert.equal(c.options.secure, true);
			assert.equal(c.options.sameSite, "none");
			assert.ok(typeof c.options.maxAge === "number");
		}

		config.node_env = "development";
		const devLogin = await invokeHandler(authController.loginUser, {
			body: { email: "a@b.com", password: "secret" },
		});
		for (const c of devLogin.cookiesSet) {
			assert.equal(c.options.secure, false);
			assert.equal(c.options.sameSite, "lax");
		}

		mock.method(authService, "googleLogin", async () => ({
			accessToken: "g-acc",
			refreshToken: "g-ref",
			user: { id: "g1", email: "g@b.com", name: "Google User" } as never,
		}));
		const googleRes = await invokeHandler(authController.googleLogin, {
			body: { idToken: "id-token" },
		});
		const googleData = googleRes.jsonPayload.data as Record<string, unknown>;
		assert.ok(googleData.user, "googleLogin response must include user");

		let capturedRefreshToken = "";
		mock.method(authService, "refreshToken", async (token: string) => {
			capturedRefreshToken = token;
			return { accessToken: "new-acc", refreshToken: "new-ref" };
		});
		await invokeHandler(authController.refreshToken, {
			cookies: {},
			body: {},
			headers: { authorization: "Bearer my-refresh-token" },
		});
		assert.equal(capturedRefreshToken, "my-refresh-token");
	});

	it("runs optionalAuth on GET /api/v1/listings, validates filters, masks email, and normalizes expired featured status", async () => {
		const sampleListing = {
			id: "11111111-1111-4111-8111-111111111111",
			landlordId: "landlord-1",
			title: "Nice Single Room",
			description: "Clean single room near campus",
			location: "Dattapara",
			city: "Savar",
			latitude: 23.876,
			longitude: 90.321,
			googleMapUrl: "https://www.google.com/maps?q=23.876,90.321",
			rentAmount: 5500,
			isFeatured: true,
			featuredUntil: new Date(Date.now() - 60_000),
			roomType: "SINGLE_ROOM",
			preferredGender: null,
			amenities: ["Wifi"],
			images: ["https://example.com/1.jpg"],
			availableFrom: new Date(),
			status: ListingStatus.AVAILABLE,
			createdAt: new Date(),
			updatedAt: new Date(),
			landlord: {
				id: "landlord-1",
				name: "Nusrat",
				email: "nusrat.jahan@example.com",
				avatar: "",
				profile: {
					phoneNumber: "+8801712345678",
					occupation: "Owner",
					bio: "Bio",
					isIdentityVerified: true,
				},
			},
			reviews: [],
			_count: { reviews: 0 },
		};

		stubProperty(prisma, "listing", {
			updateMany: async () => ({ count: 0 }),
			findMany: async () => [sampleListing],
			count: async () => 1,
			findUnique: async () => sampleListing,
		});
		stubProperty(prisma, "savedListing", {
			findUnique: async () => null,
		});
		stubProperty(prisma, "user", {
			findUnique: async () => ({
				id: "tenant-1",
				email: "tenant@example.com",
				name: "Tariqul",
				role: Role.TENANT,
				status: UserStatus.ACTIVE,
				passwordChangedAt: null,
			}),
		});

		const guestListRes = await fetch(`${baseUrl}/api/v1/listings`);
		assert.equal(guestListRes.status, 200);
		const guestListJson = (await guestListRes.json()) as {
			data: Array<{
				latitude: number | null;
				isMapLocationHidden: boolean;
			}>;
		};
		assert.equal(guestListJson.data[0]?.latitude, null);
		assert.equal(guestListJson.data[0]?.isMapLocationHidden, true);

		const validToken = jwtUtils.createToken(
			{
				userId: "tenant-1",
				email: "tenant@example.com",
				name: "Tariqul",
				role: Role.TENANT,
			},
			config.jwt_access_secret,
			"1d",
		);
		const authListRes = await fetch(`${baseUrl}/api/v1/listings`, {
			headers: { Authorization: `Bearer ${validToken}` },
		});
		assert.equal(authListRes.status, 200);
		const authListJson = (await authListRes.json()) as {
			data: Array<{
				latitude: number | null;
				isMapLocationHidden: boolean;
			}>;
		};
		assert.equal(authListJson.data[0]?.latitude, 23.876);
		assert.equal(authListJson.data[0]?.isMapLocationHidden, false);

		const badFilterRes = await fetch(
			`${baseUrl}/api/v1/listings?roomType=INVALID_TYPE`,
		);
		assert.equal(badFilterRes.status, 400);

		const singleGuestRes = await fetch(
			`${baseUrl}/api/v1/listings/${sampleListing.id}`,
		);
		assert.equal(singleGuestRes.status, 200);
		const singleGuestJson = (await singleGuestRes.json()) as {
			data: {
				isFeatured: boolean;
				featuredUntil: string | null;
				isContactMasked: boolean;
				landlord: {
					email: string;
					profile: { phoneNumber: string };
				};
			};
		};
		assert.equal(singleGuestJson.data.isContactMasked, true);
		assert.notEqual(
			singleGuestJson.data.landlord.email,
			"nusrat.jahan@example.com",
		);
		assert.match(singleGuestJson.data.landlord.email, /\*+@example\.com/);
		assert.match(singleGuestJson.data.landlord.profile.phoneNumber, /\*/);
		assert.equal(singleGuestJson.data.isFeatured, false);
		assert.equal(singleGuestJson.data.featuredUntil, null);
	});

	it("blocks fake bKash callback success and prevents replay double-boost", async () => {
		let currentPaymentStatus: PaymentStatus = PaymentStatus.UNPAID;
		let listingUpdateCalls = 0;
		let bkashExecuteCalls = 0;
		let shouldSucceedBkash = false;

		stubProperty(redisClient, "isOpen", true);
		stubProperty(redisClient, "get", async (key: string) =>
			key === "bkash:idToken" ? "mock-bkash-id-token" : null,
		);
		stubProperty(redisClient, "ttl", async () => 3000);

		let emailSentCount = 0;
		mock.method(transporter, "sendMail", async () => {
			emailSentCount += 1;
			return { messageId: "mock-msg-id" } as never;
		});

		stubProperty(prisma, "payment", {
			findUnique: async () => ({
				id: "pay-1",
				status: currentPaymentStatus,
				amount: 100,
				durationDays: 7,
				merchantInvoiceNumber: "INV-1",
				bkashPaymentId: "BKASH-PAY-1",
				gatewayResponse: { cached: true },
				listingId: "listing-1",
				landlordId: "landlord-1",
				listing: {
					id: "listing-1",
					title: "Cozy Studio",
					location: "Ashulia",
					city: "Savar",
					isFeatured: false,
					featuredUntil: null,
				},
				landlord: {
					name: "Nusrat",
					email: "nusrat@example.com",
				},
			}),
			update: async (args: { data: { status?: PaymentStatus } }) => {
				if (args.data.status) currentPaymentStatus = args.data.status;
				return {};
			},
		});

		stubProperty(
			prisma,
			"$transaction",
			async (fn: (tx: unknown) => Promise<boolean>) => {
				const fakeTx = {
					payment: {
						updateMany: async (args: { data: { status: PaymentStatus } }) => {
							if (currentPaymentStatus === PaymentStatus.PAID) {
								return { count: 0 };
							}
							currentPaymentStatus = args.data.status;
							return { count: 1 };
						},
					},
					listing: {
						update: async () => {
							listingUpdateCalls += 1;
							return {};
						},
					},
				};
				return fn(fakeTx);
			},
		);

		mock.method(globalThis, "fetch", async () => {
			bkashExecuteCalls += 1;
			if (!shouldSucceedBkash) {
				return new Response(
					JSON.stringify({ statusCode: "2029", statusMessage: "Declined" }),
					{ status: 200, headers: { "Content-Type": "application/json" } },
				);
			}
			return new Response(
				JSON.stringify({
					statusCode: "0000",
					transactionStatus: "Completed",
					trxID: "TRX999",
					paymentExecuteTime: new Date().toISOString(),
				}),
				{ status: 200, headers: { "Content-Type": "application/json" } },
			);
		});

		// 1. Fake ?status=success when bKash /execute fails
		const failedAttempt = await paymentService.boostListingCallback({
			paymentID: "BKASH-PAY-1",
			status: "success",
		});
		assert.equal(currentPaymentStatus, PaymentStatus.FAILED);
		assert.equal(listingUpdateCalls, 0);
		assert.match(failedAttempt.redirectUrl, /\?status=failure$/);

		// 2. Legitimate ?status=success with Completed + trxID transitions to PAID and boosts once
		currentPaymentStatus = PaymentStatus.UNPAID;
		shouldSucceedBkash = true;
		bkashExecuteCalls = 0;

		const validAttempt = await paymentService.boostListingCallback({
			paymentID: "BKASH-PAY-1",
			status: "success",
		});
		assert.equal(currentPaymentStatus, PaymentStatus.PAID);
		assert.equal(listingUpdateCalls, 1);
		assert.equal(bkashExecuteCalls, 1);
		assert.equal(emailSentCount, 1);
		assert.match(validAttempt.redirectUrl, /\?status=success$/);

		// 3. Replay attack on already PAID payment must NOT call bKash /execute or boost again
		const replayAttempt = await paymentService.boostListingCallback({
			paymentID: "BKASH-PAY-1",
			status: "success",
		});
		assert.equal(bkashExecuteCalls, 1, "Must not re-call bKash /execute");
		assert.equal(listingUpdateCalls, 1, "Must not boost listing a second time");
		assert.equal(emailSentCount, 1, "Must not send receipt email twice");
		assert.match(replayAttempt.redirectUrl, /\?status=success$/);
	});
});
