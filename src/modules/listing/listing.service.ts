import httpStatus from "http-status";
import type { Prisma } from "../../../generated/prisma/client";
import {
	Gender,
	ListingStatus,
	RoomType,
} from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import type { IGetPublicListingsQuery } from "./listing.interface";

const applyMapLocationPrivacy = <
	T extends {
		latitude?: number | null;
		longitude?: number | null;
		googleMapUrl?: string | null;
	},
>(
	listing: T,
	isAuthenticated: boolean,
) => {
	const hasExactLocation = Boolean(
		(listing.latitude !== null &&
			listing.latitude !== undefined &&
			listing.longitude !== null &&
			listing.longitude !== undefined) ||
			listing.googleMapUrl,
	);

	if (isAuthenticated) {
		return {
			...listing,
			isMapLocationHidden: false,
		};
	}

	return {
		...listing,
		latitude: null,
		longitude: null,
		googleMapUrl: null,
		isMapLocationHidden: hasExactLocation,
	};
};

const getAllPublicListings = async (
	query: IGetPublicListingsQuery,
	userId?: string,
) => {
	// মেয়াদ শেষ হওয়া featured লিস্টিংগুলো রিসেট করা
	await prisma.listing.updateMany({
		where: {
			isFeatured: true,
			featuredUntil: {
				lt: new Date(),
			},
		},
		data: {
			isFeatured: false,
			featuredUntil: null,
		},
	});

	const {
		searchTerm,
		city,
		roomType,
		preferredGender,
		minRent,
		maxRent,
		availableFrom,
		isFeatured,
		page = "1",
		limit = "10",
		sortBy = "createdAt",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const andConditions: Prisma.ListingWhereInput[] = [
		{
			status: ListingStatus.AVAILABLE,
		},
	];
	if (isFeatured === "true") {
		andConditions.push({
			isFeatured: true,
			featuredUntil: { gt: new Date() },
		});
	} else if (isFeatured === "false") {
		andConditions.push({ isFeatured: false });
	}

	if (searchTerm) {
		andConditions.push({
			OR: [
				{ title: { contains: searchTerm, mode: "insensitive" } },
				{ location: { contains: searchTerm, mode: "insensitive" } },
				{ city: { contains: searchTerm, mode: "insensitive" } },
				{ description: { contains: searchTerm, mode: "insensitive" } },
			],
		});
	}

	if (city) {
		andConditions.push({
			city: { contains: city, mode: "insensitive" },
		});
	}

	if (roomType) {
		if (!Object.values(RoomType).includes(roomType)) {
			throw new AppError(httpStatus.BAD_REQUEST, "Invalid roomType filter");
		}
		andConditions.push({ roomType });
	}

	if (preferredGender) {
		if (!Object.values(Gender).includes(preferredGender)) {
			throw new AppError(
				httpStatus.BAD_REQUEST,
				"Invalid preferredGender filter",
			);
		}
		andConditions.push({ preferredGender });
	}

	const parsedMinRent = minRent !== undefined ? Number(minRent) : undefined;
	const parsedMaxRent = maxRent !== undefined ? Number(maxRent) : undefined;

	if (
		(parsedMinRent !== undefined && !Number.isNaN(parsedMinRent)) ||
		(parsedMaxRent !== undefined && !Number.isNaN(parsedMaxRent))
	) {
		andConditions.push({
			rentAmount: {
				...(parsedMinRent !== undefined &&
					!Number.isNaN(parsedMinRent) && { gte: parsedMinRent }),
				...(parsedMaxRent !== undefined &&
					!Number.isNaN(parsedMaxRent) && { lte: parsedMaxRent }),
			},
		});
	}

	if (availableFrom && !Number.isNaN(Date.parse(availableFrom))) {
		andConditions.push({
			availableFrom: {
				lte: new Date(availableFrom),
			},
		});
	}

	const whereConditions: Prisma.ListingWhereInput = { AND: andConditions };

	const allowedSortFields = ["createdAt", "rentAmount", "availableFrom"];
	const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [listings, total] = await Promise.all([
		prisma.listing.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: [{ isFeatured: "desc" }, { [safeSortBy]: safeSortOrder }],
			include: {
				landlord: {
					select: {
						id: true,
						name: true,
						avatar: true,
						profile: {
							select: {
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
		}),
		prisma.listing.count({
			where: whereConditions,
		}),
	]);

	const formattedListings = listings.map((item) =>
		applyMapLocationPrivacy(item, Boolean(userId)),
	);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: formattedListings,
	};
};

const maskPhoneNumber = (phone: string | null | undefined): string | null => {
	if (!phone) return null;
	const trimmed = phone.trim();
	if (trimmed.length <= 5) return "*****";
	return `${trimmed.slice(0, 5)}${"*".repeat(trimmed.length - 5)}`;
};

const maskEmail = (email: string | null | undefined): string | null => {
	if (!email) return null;
	const [local, domain] = email.split("@");
	if (!local || !domain) return "***@***";
	const visible = local.slice(0, Math.min(2, local.length));
	return `${visible}${"*".repeat(Math.max(3, local.length - visible.length))}@${domain}`;
};

const getSinglePublicListing = async (listingId: string, userId?: string) => {
	const [listing, savedRecord] = await Promise.all([
		prisma.listing.findUnique({
			where: {
				id: listingId,
			},
			include: {
				landlord: {
					select: {
						id: true,
						name: true,
						email: true,
						avatar: true,
						profile: {
							select: {
								phoneNumber: true,
								occupation: true,
								bio: true,
								isIdentityVerified: true,
							},
						},
					},
				},
				reviews: {
					orderBy: {
						createdAt: "desc",
					},
					include: {
						tenant: {
							select: {
								id: true,
								name: true,
								avatar: true,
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
		}),
		userId
			? prisma.savedListing.findUnique({
					where: {
						tenantId_listingId: {
							tenantId: userId,
							listingId,
						},
					},
					select: {
						id: true,
					},
				})
			: Promise.resolve(null),
	]);

	if (
		!listing ||
		listing.status === ListingStatus.PENDING_VERIFICATION ||
		listing.status === ListingStatus.BLOCKED
	) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	const isAuthenticated = Boolean(userId);
	const rawPhone = listing.landlord.profile?.phoneNumber ?? null;
	const isStillFeatured = Boolean(
		listing.isFeatured &&
			listing.featuredUntil &&
			listing.featuredUntil > new Date(),
	);

	return applyMapLocationPrivacy(
		{
			...listing,
			isFeatured: isStillFeatured,
			featuredUntil: isStillFeatured ? listing.featuredUntil : null,
			isContactMasked: !isAuthenticated,
			isSaved: Boolean(savedRecord),
			landlord: {
				...listing.landlord,
				email: isAuthenticated
					? listing.landlord.email
					: maskEmail(listing.landlord.email),
				profile: listing.landlord.profile
					? {
							...listing.landlord.profile,
							phoneNumber: isAuthenticated
								? rawPhone
								: maskPhoneNumber(rawPhone),
						}
					: null,
			},
		},
		isAuthenticated,
	);
};

const getListingsByLandlord = async (
	landlordId: string,
	query: { page?: string; limit?: string },
	userId?: string,
) => {
	const landlord = await prisma.user.findUnique({
		where: { id: landlordId },
		select: {
			id: true,
			name: true,
			avatar: true,
			status: true,
			createdAt: true,
			profile: {
				select: {
					occupation: true,
					bio: true,
					isIdentityVerified: true,
				},
			},
		},
	});

	if (!landlord || landlord.status === "BLOCKED") {
		throw new AppError(httpStatus.NOT_FOUND, "Landlord not found");
	}

	const { page = "1", limit = "10" } = query;
	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const whereConditions = {
		landlordId,
		status: ListingStatus.AVAILABLE,
	};

	const [listings, total] = await Promise.all([
		prisma.listing.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: { createdAt: "desc" },
			include: {
				_count: {
					select: {
						reviews: true,
					},
				},
			},
		}),
		prisma.listing.count({
			where: whereConditions,
		}),
	]);

	const formattedListings = listings.map((item) =>
		applyMapLocationPrivacy(item, Boolean(userId)),
	);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: {
			landlord,
			listings: formattedListings,
		},
	};
};

export const listingService = {
	getAllPublicListings,
	getSinglePublicListing,
	getListingsByLandlord,
};
