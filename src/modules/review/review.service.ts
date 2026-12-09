import httpStatus from "http-status";
import { ListingStatus, Role } from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import type {
	ICreateReviewPayload,
	IGetListingReviewsQuery,
	IUpdateReviewPayload,
} from "./review.interface";
import { AppError } from "../../utils/AppError";

const createReview = async (
	tenantId: string,
	payload: ICreateReviewPayload,
) => {
	const listing = await prisma.listing.findUnique({
		where: { id: payload.listingId },
		select: {
			id: true,
			landlordId: true,
			status: true,
		},
	});

	if (!listing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (
		listing.status === ListingStatus.PENDING_VERIFICATION ||
		listing.status === ListingStatus.BLOCKED
	) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Cannot review an unverified or blocked listing",
		);
	}

	if (listing.landlordId === tenantId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You cannot review your own listing",
		);
	}

	const existingReview = await prisma.review.findUnique({
		where: {
			listingId_tenantId: {
				listingId: payload.listingId,
				tenantId,
			},
		},
	});

	if (existingReview) {
		throw new AppError(
			httpStatus.CONFLICT,
			"You have already submitted a review for this listing",
		);
	}

	const review = await prisma.review.create({
		data: {
			listingId: payload.listingId,
			tenantId,
			rating: payload.rating,
			comment: payload.comment,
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
	});

	return review;
};

const getReviewsByListing = async (
	listingId: string,
	query: IGetListingReviewsQuery,
) => {
	const listing = await prisma.listing.findUnique({
		where: { id: listingId },
		select: { id: true, status: true },
	});

	if (
		!listing ||
		listing.status === ListingStatus.PENDING_VERIFICATION ||
		listing.status === ListingStatus.BLOCKED
	) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	const {
		page = "1",
		limit = "10",
		sortBy = "createdAt",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const allowedSortFields = ["createdAt", "rating"];
	const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [reviews, ratingStats] = await Promise.all([
		prisma.review.findMany({
			where: { listingId },
			skip,
			take: limitNumber,
			orderBy: {
				[safeSortBy]: safeSortOrder,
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
		}),
		prisma.review.aggregate({
			where: { listingId },
			_avg: { rating: true },
			_count: { id: true },
		}),
	]);

	const total = ratingStats._count.id;
	const averageRating = ratingStats._avg.rating
		? Number(ratingStats._avg.rating.toFixed(1))
		: 0;

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		summary: {
			averageRating,
			totalReviews: total,
		},
		data: reviews,
	};
};

const updateReview = async (
	tenantId: string,
	reviewId: string,
	payload: IUpdateReviewPayload,
) => {
	const existingReview = await prisma.review.findUnique({
		where: { id: reviewId },
	});

	if (!existingReview) {
		throw new AppError(httpStatus.NOT_FOUND, "Review not found");
	}

	if (existingReview.tenantId !== tenantId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to update this review",
		);
	}

	const updatedReview = await prisma.review.update({
		where: { id: reviewId },
		data: {
			...(payload.rating !== undefined && { rating: payload.rating }),
			...(payload.comment !== undefined && { comment: payload.comment }),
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
	});

	return updatedReview;
};

const deleteReview = async (
	userId: string,
	userRole: Role,
	reviewId: string,
) => {
	const existingReview = await prisma.review.findUnique({
		where: { id: reviewId },
	});

	if (!existingReview) {
		throw new AppError(httpStatus.NOT_FOUND, "Review not found");
	}

	if (userRole !== Role.ADMIN && existingReview.tenantId !== userId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to delete this review",
		);
	}

	await prisma.review.delete({
		where: { id: reviewId },
	});

	return null;
};

const getMyReviews = async (
	tenantId: string,
	query: IGetListingReviewsQuery,
) => {
	const { page = "1", limit = "10" } = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const [reviews, total] = await Promise.all([
		prisma.review.findMany({
			where: { tenantId },
			skip,
			take: limitNumber,
			orderBy: { createdAt: "desc" },
			include: {
				listing: {
					select: {
						id: true,
						title: true,
						location: true,
						city: true,
						images: true,
						rentAmount: true,
					},
				},
			},
		}),
		prisma.review.count({
			where: { tenantId },
		}),
	]);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: reviews,
	};
};

export const reviewService = {
	createReview,
	getReviewsByListing,
	updateReview,
	deleteReview,
	getMyReviews,
};
