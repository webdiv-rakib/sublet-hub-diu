import httpStatus from "http-status";
import type { Prisma } from "../../../generated/prisma/client";
import {
	ListingStatus,
	PaymentStatus,
	Role,
	UserStatus,
} from "../../../generated/prisma/enums";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import type {
	IGetAllUsersQuery,
	IUpdateUserStatusPayload,
	IVerifyListingStatusPayload,
	IVerifyUserIdentityPayload,
} from "./admin.interface";

const extractCloudinaryPublicId = (imageUrl: string): string | null => {
	try {
		const urlParts = imageUrl.split("/upload/");
		const rawPath = urlParts[1];
		if (!rawPath) return null;

		// Remove version prefix (e.g., v1712345678/) and file extension
		const pathWithoutVersion = rawPath.replace(/^v\d+\//, "");
		const lastDotIndex = pathWithoutVersion.lastIndexOf(".");

		return lastDotIndex !== -1
			? pathWithoutVersion.slice(0, lastDotIndex)
			: pathWithoutVersion;
	} catch {
		return null;
	}
};

const verifyUserIdentity = async (
	targetUserId: string,
	payload: IVerifyUserIdentityPayload,
) => {
	const targetUser = await prisma.user.findUnique({
		where: { id: targetUserId },
		include: { profile: true },
	});

	if (!targetUser) {
		throw new AppError(httpStatus.NOT_FOUND, "User not found");
	}

	if (!targetUser.profile) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"User has not created a profile yet",
		);
	}

	if (
		payload.isIdentityVerified &&
		(!targetUser.profile.nidOrPassportNumber || !targetUser.profile.dateOfBirth)
	) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Cannot verify identity: user must submit both NID/Passport number and date of birth first",
		);
	}

	const updatedUser = await prisma.user.update({
		where: { id: targetUserId },
		data: {
			profile: {
				update: {
					isIdentityVerified: payload.isIdentityVerified,
				},
			},
		},
		omit: {
			password: true,
		},
		include: {
			profile: true,
		},
	});

	return updatedUser;
};

const getAllUsers = async (query: IGetAllUsersQuery) => {
	const {
		searchTerm,
		role,
		status,
		isIdentityVerified,
		page = "1",
		limit = "10",
		sortBy = "createdAt",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const andConditions: Prisma.UserWhereInput[] = [];

	if (searchTerm) {
		andConditions.push({
			OR: [
				{ name: { contains: searchTerm, mode: "insensitive" } },
				{ email: { contains: searchTerm, mode: "insensitive" } },
				{
					profile: {
						phoneNumber: { contains: searchTerm, mode: "insensitive" },
					},
				},
			],
		});
	}

	if (role) {
		if (!Object.values(Role).includes(role)) {
			throw new AppError(httpStatus.BAD_REQUEST, "Invalid role filter");
		}
		andConditions.push({ role });
	}

	if (status) {
		if (!Object.values(UserStatus).includes(status)) {
			throw new AppError(httpStatus.BAD_REQUEST, "Invalid user status filter");
		}
		andConditions.push({ status });
	}

	if (isIdentityVerified === "true" || isIdentityVerified === "false") {
		andConditions.push({
			profile: {
				isIdentityVerified: isIdentityVerified === "true",
			},
		});
	}

	const whereConditions: Prisma.UserWhereInput =
		andConditions.length > 0 ? { AND: andConditions } : {};

	const allowedSortFields = ["createdAt", "updatedAt", "name", "email", "role"];
	const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [users, total] = await Promise.all([
		prisma.user.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: {
				[safeSortBy]: safeSortOrder,
			},
			omit: {
				password: true,
			},
			include: {
				profile: true,
			},
		}),
		prisma.user.count({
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
		data: users,
	};
};

const updateUserStatus = async (
	adminId: string,
	targetUserId: string,
	payload: IUpdateUserStatusPayload,
) => {
	if (adminId === targetUserId) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"You cannot change your own account status",
		);
	}

	const targetUser = await prisma.user.findUnique({
		where: { id: targetUserId },
	});

	if (!targetUser) {
		throw new AppError(httpStatus.NOT_FOUND, "User not found");
	}

	const updatedUser = await prisma.user.update({
		where: { id: targetUserId },
		data: {
			status: payload.status,
		},
		omit: {
			password: true,
		},
		include: {
			profile: true,
		},
	});

	return updatedUser;
};

const verifyListingStatus = async (
	listingId: string,
	payload: IVerifyListingStatusPayload,
) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	const updatedListing = await prisma.listing.update({
		where: { id: listingId },
		data: {
			status: payload.status,
		},
		include: {
			landlord: {
				select: {
					id: true,
					name: true,
					email: true,
				},
			},
		},
	});

	return updatedListing;
};

const getAllAdminListings = async (query: {
	searchTerm?: string;
	status?: ListingStatus;
	page?: string;
	limit?: string;
}) => {
	const { searchTerm, status, page = "1", limit = "10" } = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const andConditions: Prisma.ListingWhereInput[] = [];

	if (searchTerm) {
		andConditions.push({
			OR: [
				{ title: { contains: searchTerm, mode: "insensitive" } },
				{ location: { contains: searchTerm, mode: "insensitive" } },
				{ city: { contains: searchTerm, mode: "insensitive" } },
			],
		});
	}

	if (status) {
		if (!Object.values(ListingStatus).includes(status)) {
			throw new AppError(
				httpStatus.BAD_REQUEST,
				"Invalid listing status filter",
			);
		}
		andConditions.push({ status });
	}

	const whereConditions: Prisma.ListingWhereInput =
		andConditions.length > 0 ? { AND: andConditions } : {};

	const [listings, total] = await Promise.all([
		prisma.listing.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: { createdAt: "desc" },
			include: {
				landlord: {
					select: {
						id: true,
						name: true,
						email: true,
						profile: {
							select: {
								phoneNumber: true,
								isIdentityVerified: true,
							},
						},
					},
				},
			},
		}),
		prisma.listing.count({ where: whereConditions }),
	]);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: listings,
	};
};

const getAdminDashboardStats = async () => {
	const [
		usersByRole,
		listingsByStatus,
		activeFeaturedListings,
		paymentsByStatus,
		paidRevenueAggregate,
		totalReviews,
		totalSavedListings,
	] = await Promise.all([
		prisma.user.groupBy({
			by: ["role"],
			_count: { id: true },
		}),
		prisma.listing.groupBy({
			by: ["status"],
			_count: { id: true },
		}),
		prisma.listing.count({
			where: {
				isFeatured: true,
				featuredUntil: {
					gt: new Date(),
				},
			},
		}),
		prisma.payment.groupBy({
			by: ["status"],
			_count: { id: true },
		}),
		prisma.payment.aggregate({
			where: {
				status: PaymentStatus.PAID,
			},
			_sum: {
				amount: true,
			},
		}),
		prisma.review.count(),
		prisma.savedListing.count(),
	]);

	const users = {
		total: 0,
		TENANT: 0,
		LANDLORD: 0,
		ADMIN: 0,
	};

	for (const item of usersByRole) {
		users[item.role] = item._count.id;
		users.total += item._count.id;
	}

	const listings = {
		total: 0,
		AVAILABLE: 0,
		OCCUPIED: 0,
		PENDING_VERIFICATION: 0,
		BLOCKED: 0,
		activeFeatured: activeFeaturedListings,
	};

	for (const item of listingsByStatus) {
		listings[item.status] = item._count.id;
		listings.total += item._count.id;
	}

	const payments = {
		totalTransactions: 0,
		PAID: 0,
		UNPAID: 0,
		FAILED: 0,
		CANCELLED: 0,
		REFUNDED: 0,
		totalPaidRevenue: Number(paidRevenueAggregate._sum.amount || 0),
	};

	for (const item of paymentsByStatus) {
		payments[item.status] = item._count.id;
		payments.totalTransactions += item._count.id;
	}

	return {
		users,
		listings,
		payments,
		totalReviews,
		totalSavedListings,
	};
};

const deleteListingByAdmin = async (listingId: string) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
		select: {
			id: true,
			images: true,
		},
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	await prisma.listing.delete({
		where: { id: listingId },
	});

	// Clean up all listing images from Cloudinary
	if (existingListing.images.length > 0) {
		await Promise.allSettled(
			existingListing.images.map((url) => {
				const publicId = extractCloudinaryPublicId(url);
				return publicId
					? cloudinary.uploader.destroy(publicId)
					: Promise.resolve();
			}),
		);
	}

	return null;
};

const getAllPayments = async (query: Record<string, unknown>) => {
	const {
		searchTerm,
		status,
		page = "1",
		limit = "10",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const andConditions: Prisma.PaymentWhereInput[] = [];

	if (
		status &&
		Object.values(PaymentStatus).includes(status as PaymentStatus)
	) {
		andConditions.push({
			status: status as PaymentStatus,
		});
	}

	if (searchTerm) {
		const term = String(searchTerm);
		andConditions.push({
			OR: [
				{
					merchantInvoiceNumber: {
						contains: term,
						mode: "insensitive",
					},
				},
				{
					bkashTrxId: {
						contains: term,
						mode: "insensitive",
					},
				},
				{
					bkashPaymentId: {
						contains: term,
						mode: "insensitive",
					},
				},
				{
					listing: {
						title: {
							contains: term,
							mode: "insensitive",
						},
					},
				},
				{
					landlord: {
						OR: [
							{ name: { contains: term, mode: "insensitive" } },
							{ email: { contains: term, mode: "insensitive" } },
						],
					},
				},
			],
		});
	}

	const whereConditions: Prisma.PaymentWhereInput =
		andConditions.length > 0 ? { AND: andConditions } : {};

	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [payments, total, paidRevenueAggregate] = await Promise.all([
		prisma.payment.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: {
				createdAt: safeSortOrder,
			},
			select: {
				id: true,
				status: true,
				amount: true,
				currency: true,
				paymentGateway: true,
				merchantInvoiceNumber: true,
				bkashPaymentId: true,
				bkashTrxId: true,
				durationDays: true,
				paidAt: true,
				createdAt: true,
				updatedAt: true,
				landlord: {
					select: {
						id: true,
						name: true,
						email: true,
						avatar: true,
					},
				},
				listing: {
					select: {
						id: true,
						title: true,
						city: true,
						location: true,
						isFeatured: true,
						featuredUntil: true,
					},
				},
			},
		}),
		prisma.payment.count({
			where: whereConditions,
		}),
		prisma.payment.aggregate({
			where: {
				status: PaymentStatus.PAID,
			},
			_sum: {
				amount: true,
			},
			_count: {
				id: true,
			},
		}),
	]);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		summary: {
			totalPaidRevenue: Number(paidRevenueAggregate._sum.amount || 0),
			totalPaidCount: paidRevenueAggregate._count.id,
		},
		data: payments,
	};
};

export const adminService = {
	verifyUserIdentity,
	updateUserStatus,
	getAllUsers,
	verifyListingStatus,
	getAllAdminListings,
	getAdminDashboardStats,
	deleteListingByAdmin,
	getAllPayments,
};
