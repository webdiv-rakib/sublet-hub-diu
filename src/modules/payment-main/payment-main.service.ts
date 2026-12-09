import crypto from "crypto";
import httpStatus from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { ListingStatus, PaymentStatus } from "../../../generated/prisma/enums";
import config from "../../config";
import { getBkashIdToken } from "../../lib/bkash";
import { transporter } from "../../lib/nodeMailer";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { renderTemplate } from "../../utils/renderTemplate";

export const BOOST_PLANS = {
	"7_DAYS": { days: 7, amount: "100" },
	"15_DAYS": { days: 15, amount: "180" },
	"30_DAYS": { days: 30, amount: "300" },
} as const;
export type TBoostPlan = keyof typeof BOOST_PLANS;

const boostListing = async (
	landlordId: string,
	payload: { listingId: string; plan: keyof typeof BOOST_PLANS },
) => {
	const listing = await prisma.listing.findUnique({
		where: { id: payload.listingId },
	});

	if (!listing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (listing.landlordId !== landlordId) {
		throw new AppError(httpStatus.FORBIDDEN, "Unauthorized listing access");
	}

	if (listing.status !== ListingStatus.AVAILABLE) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Only approved AVAILABLE listings can be boosted",
		);
	}

	const bkashIdToken = await getBkashIdToken();
	if (!bkashIdToken) {
		throw new AppError(
			httpStatus.BAD_GATEWAY,
			"Failed to obtain bKash access token",
		);
	}

	const selectedPlan = BOOST_PLANS[payload.plan];
	const merchantInvoiceNumber = `INV-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

	// Check for an existing incomplete payment record for this listing & landlord
	const existingIncompletePayment = await prisma.payment.findFirst({
		where: {
			listingId: listing.id,
			landlordId,
			status: {
				in: [
					PaymentStatus.UNPAID,
					PaymentStatus.FAILED,
					PaymentStatus.CANCELLED,
				],
			},
		},
		orderBy: { createdAt: "desc" },
	});

	const paymentRecord = existingIncompletePayment
		? await prisma.payment.update({
				where: { id: existingIncompletePayment.id },
				data: {
					amount: Number(selectedPlan.amount),
					durationDays: selectedPlan.days,
					merchantInvoiceNumber,
					payerReference: landlordId,
					status: PaymentStatus.UNPAID,
					bkashPaymentId: null,
					bkashTrxId: null,
					paidAt: null,
					gatewayResponse: Prisma.DbNull,
				},
			})
		: await prisma.payment.create({
				data: {
					landlordId,
					listingId: listing.id,
					amount: Number(selectedPlan.amount),
					durationDays: selectedPlan.days,
					merchantInvoiceNumber,
					payerReference: landlordId,
					status: PaymentStatus.UNPAID,
				},
			});

	const bkashCreatePaymentResponse = await fetch(
		`${config.bkash_base_url}/tokenized-checkout/payment/create`,
		{
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
				Authorization: bkashIdToken,
				"X-App-Key": config.bkash_app_key,
			},
			body: JSON.stringify({
				payerReference: landlordId,
				callbackURL: `${config.bkash_callback_url}/payments/boost-listing/payment/callback`,
				amount: selectedPlan.amount,
				currency: "BDT",
				intent: "sale",
				merchantInvoiceNumber,
				subMerchantName: "SubletHub",
				merchantAssociationInfo: "MI05MID54RF09123456789",
			}),
		},
	);

	const bkashCreatePaymentResult = await bkashCreatePaymentResponse
		.json()
		.catch(() => null);
	const createdPaymentId =
		bkashCreatePaymentResult?.paymentId || bkashCreatePaymentResult?.paymentID;

	if (!bkashCreatePaymentResponse.ok || !createdPaymentId) {
		await prisma.payment.update({
			where: { id: paymentRecord.id },
			data: {
				status: PaymentStatus.FAILED,
				gatewayResponse: bkashCreatePaymentResult ?? Prisma.DbNull,
			},
		});
		throw new AppError(
			httpStatus.BAD_GATEWAY,
			bkashCreatePaymentResult?.statusMessage ||
				"Failed to initiate bKash payment",
		);
	}

	await prisma.payment.update({
		where: { id: paymentRecord.id },
		data: {
			bkashPaymentId: createdPaymentId,
			gatewayResponse: bkashCreatePaymentResult,
		},
	});

	return bkashCreatePaymentResult;
};

const boostListingCallback = async (query: Record<string, unknown>) => {
	const paymentId =
		typeof query.paymentID === "string" ? query.paymentID : undefined;
	if (!paymentId) {
		throw new AppError(httpStatus.BAD_REQUEST, "Payment ID is missing");
	}

	const status = typeof query.status === "string" ? query.status : undefined;
	if (!status) {
		throw new AppError(httpStatus.BAD_REQUEST, "Payment status is missing");
	}

	const paymentRecord = await prisma.payment.findUnique({
		where: { bkashPaymentId: paymentId },
		include: {
			listing: true,
			landlord: {
				select: {
					name: true,
					email: true,
				},
			},
		},
	});

	if (!paymentRecord) {
		throw new AppError(httpStatus.NOT_FOUND, "Payment record not found");
	}

	// Idempotency guard: never re-execute or double-extend an already PAID payment
	if (paymentRecord.status === PaymentStatus.PAID) {
		return {
			executedPaymentResult: paymentRecord.gatewayResponse,
			redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=success`,
		};
	}

	if (status !== "success") {
		const normalizedStatus = status === "cancel" ? "cancel" : "failure";
		await prisma.payment.update({
			where: { id: paymentRecord.id },
			data: {
				status:
					normalizedStatus === "cancel"
						? PaymentStatus.CANCELLED
						: PaymentStatus.FAILED,
			},
		});

		return {
			executedPaymentResult: null,
			redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=${normalizedStatus}`,
		};
	}

	const bkashIdToken = await getBkashIdToken();

	if (!bkashIdToken) {
		throw new AppError(
			httpStatus.BAD_GATEWAY,
			"Failed to obtain bKash access token",
		);
	}

	const executedPaymentResponse = await fetch(
		`${config.bkash_base_url}/tokenized-checkout/payment/execute`,
		{
			method: "POST",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
				Authorization: bkashIdToken,
				"X-App-Key": config.bkash_app_key,
			},
			body: JSON.stringify({
				paymentId,
			}),
		},
	);

	const executedPaymentResult = await executedPaymentResponse
		.json()
		.catch(() => null);

	const trxId = executedPaymentResult?.trxID || executedPaymentResult?.trxId;
	const isPaymentCompleted =
		executedPaymentResponse.ok &&
		(executedPaymentResult?.statusCode === "0000" ||
			executedPaymentResult?.transactionStatus === "Completed") &&
		Boolean(trxId);

	if (!isPaymentCompleted) {
		await prisma.payment.update({
			where: { id: paymentRecord.id },
			data: {
				status: PaymentStatus.FAILED,
				gatewayResponse: executedPaymentResult ?? Prisma.DbNull,
			},
		});

		return {
			executedPaymentResult,
			redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=failure`,
		};
	}

	const now = new Date();
	const baseDate =
		paymentRecord.listing.isFeatured &&
		paymentRecord.listing.featuredUntil &&
		paymentRecord.listing.featuredUntil > now
			? paymentRecord.listing.featuredUntil
			: now;

	const newFeaturedUntil = new Date(
		baseDate.getTime() + paymentRecord.durationDays * 24 * 60 * 60 * 1000,
	);

	const didTransitionToPaid = await prisma.$transaction(async (tx) => {
		const updated = await tx.payment.updateMany({
			where: {
				id: paymentRecord.id,
				status: { not: PaymentStatus.PAID },
			},
			data: {
				status: PaymentStatus.PAID,
				bkashTrxId: trxId,
				paidAt:
					executedPaymentResult.paymentExecuteTime || new Date().toISOString(),
				gatewayResponse: executedPaymentResult,
			},
		});

		if (updated.count === 0) {
			return false;
		}

		await tx.listing.update({
			where: { id: paymentRecord.listingId },
			data: {
				isFeatured: true,
				featuredUntil: newFeaturedUntil,
			},
		});

		return true;
	});

	if (didTransitionToPaid) {
		try {
			const landlordName = paymentRecord.landlord.name || "Landlord";
			const featuredUntilFormatted = newFeaturedUntil.toLocaleString("en-BD", {
				timeZone: "Asia/Dhaka",
			});

			const html = await renderTemplate("boost-payment-receipt.ejs", {
				landlordName,
				listingTitle: paymentRecord.listing.title,
				listingLocation: `${paymentRecord.listing.location}, ${paymentRecord.listing.city}`,
				merchantInvoiceNumber: paymentRecord.merchantInvoiceNumber,
				bkashTrxId: trxId,
				durationDays: paymentRecord.durationDays,
				amount: paymentRecord.amount,
				paidAt: now.toLocaleString("en-BD", { timeZone: "Asia/Dhaka" }),
				featuredUntil: featuredUntilFormatted,
				dashboardUrl: `${config.frontend_url}/dashboard/my-listings`,
				year: now.getFullYear(),
			});

			await transporter.sendMail({
				from: `"SubletHub" <${config.smtp_sender}>`,
				to: paymentRecord.landlord.email,
				subject: `SubletHub — Property Boost Payment Confirmed (${paymentRecord.merchantInvoiceNumber})`,
				text: `Hi ${landlordName}, your payment of BDT ${paymentRecord.amount} (bKash TrxID: ${trxId}) to boost "${paymentRecord.listing.title}" for ${paymentRecord.durationDays} days is confirmed. Your listing will remain featured until ${featuredUntilFormatted}.`,
				html,
			});
		} catch (emailError) {
			console.error("Failed to send boost payment receipt email:", emailError);
		}
	}

	return {
		executedPaymentResult,
		redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=success`,
	};
};

export const paymentService = {
	boostListing,
	boostListingCallback,
};
