import httpStatus from "http-status";
import { getBkashIdToken } from "./../../lib/bkash";
import config from "../../config";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { ListingStatus, PaymentStatus } from "../../../generated/prisma/enums";
import ejs from "ejs";
import path from "path";
import { transporter } from "../../lib/nodeMailer";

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

	const bkashIdTOken = await getBkashIdToken();
	if (!bkashIdTOken) {
		throw new Error("No Bkash Access Token Found");
	}

	const selectedPlan = BOOST_PLANS[payload.plan];
	const merchantInvoiceNumber = `INV-${Date.now()}`;

	// এই লিস্টিংয়ের জন্য আগে থেকে UNPAID / FAILED / CANCELLED কোনো রেকর্ড আছে কি না চেক করা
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
				gatewayResponse: undefined,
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
				Authorization: bkashIdTOken,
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

	const bkashCreatePaymentResult = await bkashCreatePaymentResponse.json();

	if (bkashCreatePaymentResult?.paymentId) {
		await prisma.payment.update({
			where: { id: paymentRecord.id },
			data: {
				bkashPaymentId: bkashCreatePaymentResult.paymentId,
				gatewayResponse: bkashCreatePaymentResult,
			},
		});
	}

	return bkashCreatePaymentResult;
};

const boostListingCallback = async (query: Record<string, any>) => {
	const paymentId = query.paymentID;
	if (!paymentId) {
		throw new Error("payment ID Missing");
	}
	const status = query.status;
	if (!status) {
		throw new Error("Payment Status is Missing");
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
		throw new Error("Payment record not found");
	}

	if (status === "failure" || status === "cancel") {
		await prisma.payment.update({
			where: { id: paymentRecord.id },
			data: {
				status:
					status === "cancel" ? PaymentStatus.CANCELLED : PaymentStatus.FAILED,
			},
		});

		return {
			executedPaymentResult: null,
			redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=${status}`,
		};
	}

	const bkashIdToken = await getBkashIdToken();

	if (!bkashIdToken) {
		throw new Error("No Bkash Access Token Found");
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
				paymentId: paymentId,
			}),
		},
	);

	const executedPaymentResult = await executedPaymentResponse.json();

	if (status === "success") {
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

		const trxId =
			executedPaymentResult.trxID || executedPaymentResult.trxId || "N/A";

		await prisma.$transaction([
			prisma.payment.update({
				where: { id: paymentRecord.id },
				data: {
					status: PaymentStatus.PAID,
					bkashTrxId: trxId,
					paidAt:
						executedPaymentResult.paymentExecuteTime ||
						new Date().toISOString(),
					gatewayResponse: executedPaymentResult,
				},
			}),
			prisma.listing.update({
				where: { id: paymentRecord.listingId },
				data: {
					isFeatured: true,
					featuredUntil: newFeaturedUntil,
				},
			}),
		]);

		try {
			const landlordName = paymentRecord.landlord.name || "Landlord";
			const featuredUntilFormatted = newFeaturedUntil.toLocaleString("en-BD", {
				timeZone: "Asia/Dhaka",
			});

			const templatePath = path.join(
				process.cwd(),
				"src/templates/boost-payment-receipt.ejs",
			);

			const html = await ejs.renderFile(templatePath, {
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

		return {
			executedPaymentResult,
			redirectUrl: `${config.frontend_url}/dashboard/my-listings?status=success`,
		};
	}

	return {
		executedPaymentResult,
		redirectUrl: `${config.frontend_url}/dashboard/my-listings`,
	};
};

export const paymentService = {
	boostListing,
	boostListingCallback,
};
