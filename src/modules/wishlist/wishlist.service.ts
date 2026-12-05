import httpStatus from "http-status";
import { ListingStatus } from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import type {
	IGetMyWishlistQuery,
	IToggleWishlistPayload,
} from "./wishlist.interface";
import { AppError } from "../../utils/AppError";

const toggleSavedListing = async (
	tenantId: string,
	payload: IToggleWishlistPayload,
) => {
	const listing = await prisma.listing.findUnique({
		where: { id: payload.listingId },
		select: {
			id: true,
			status: true,
		},
	});

	if (
		!listing ||
		listing.status === ListingStatus.PENDING_VERIFICATION ||
		listing.status === ListingStatus.BLOCKED
	) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	const existingSaved = await prisma.savedListing.findUnique({
		where: {
			tenantId_listingId: {
				tenantId,
				listingId: payload.listingId,
			},
		},
	});

	if (existingSaved) {
		await prisma.savedListing.delete({
			where: { id: existingSaved.id },
		});

		return {
			isSaved: false,
			listingId: payload.listingId,
		};
	}

	const savedListing = await prisma.savedListing.create({
		data: {
			tenantId,
			listingId: payload.listingId,
		},
	});

	return {
		isSaved: true,
		listingId: payload.listingId,
		savedListing,
	};
};

const getMySavedListings = async (
	tenantId: string,
	query: IGetMyWishlistQuery,
) => {
	const { page = "1", limit = "10" } = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const whereConditions = {
		tenantId,
		listing: {
			status: {
				in: [ListingStatus.AVAILABLE, ListingStatus.OCCUPIED],
			},
		},
	};

	const [savedItems, total] = await Promise.all([
		prisma.savedListing.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: { createdAt: "desc" },
			include: {
				listing: {
					include: {
						landlord: {
							select: {
								id: true,
								name: true,
								avatar: true,
								profile: {
									select: {
										phoneNumber: true,
										isIdentityVerified: true,
									},
								},
							},
						},
						_count: {
							select: {
								reviews: true,
							},
						},
					},
				},
			},
		}),
		prisma.savedListing.count({
			where: whereConditions,
		}),
	]);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: savedItems,
	};
};

const removeSavedListing = async (tenantId: string, listingId: string) => {
	const existingSaved = await prisma.savedListing.findUnique({
		where: {
			tenantId_listingId: {
				tenantId,
				listingId,
			},
		},
	});

	if (!existingSaved) {
		throw new AppError(
			httpStatus.NOT_FOUND,
			"Listing is not in your saved list",
		);
	}

	await prisma.savedListing.delete({
		where: { id: existingSaved.id },
	});

	return null;
};

export const wishlistService = {
	toggleSavedListing,
	getMySavedListings,
	removeSavedListing,
};
