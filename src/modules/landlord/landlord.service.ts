import httpStatus from "http-status";
import type { UploadApiResponse } from "cloudinary";
import type { Prisma } from "../../../generated/prisma/client";
import {
	ListingStatus,
	PaymentStatus,
	RoomType,
	UserStatus,
} from "../../../generated/prisma/enums";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import type {
	ICreateListingPayload,
	IGetMyListingsQuery,
	IUpdateListingImagesPayload,
	IUpdateListingPayload,
	IUpdateListingStatusPayload,
} from "./landlord.interface";

const uploadBufferToCloudinary = (
	buffer: Buffer,
): Promise<UploadApiResponse> => {
	return new Promise((resolve, reject) => {
		cloudinary.uploader
			.upload_stream(
				{
					folder: "sublethub/listings",
					resource_type: "image",
				},
				(error, result) => {
					if (error) return reject(error);
					if (!result) {
						return reject(new Error("No result returned from Cloudinary"));
					}
					resolve(result);
				},
			)
			.end(buffer);
	});
};

const parseMapLocation = (payload: {
	latitude?: string | number | null;
	longitude?: string | number | null;
	googleMapUrl?: string | null;
}) => {
	const lat =
		payload.latitude !== undefined &&
		payload.latitude !== null &&
		payload.latitude !== ""
			? Number(payload.latitude)
			: undefined;

	const lng =
		payload.longitude !== undefined &&
		payload.longitude !== null &&
		payload.longitude !== ""
			? Number(payload.longitude)
			: undefined;

	const validLat = lat !== undefined && !Number.isNaN(lat) ? lat : undefined;
	const validLng = lng !== undefined && !Number.isNaN(lng) ? lng : undefined;

	let mapUrl = payload.googleMapUrl?.trim() || undefined;
	if (!mapUrl && validLat !== undefined && validLng !== undefined) {
		mapUrl = `https://www.google.com/maps?q=${validLat},${validLng}`;
	}

	return {
		...(validLat !== undefined && { latitude: validLat }),
		...(validLng !== undefined && { longitude: validLng }),
		...(mapUrl !== undefined && { googleMapUrl: mapUrl }),
	};
};

const createListing = async (
	landlordId: string,
	payload: ICreateListingPayload,
	files: Express.Multer.File[],
) => {
	const landlord = await prisma.user.findUnique({
		where: { id: landlordId },
		include: {
			profile: {
				select: {
					phoneNumber: true,
					isIdentityVerified: true,
				},
			},
		},
	});

	if (!landlord) {
		throw new AppError(httpStatus.NOT_FOUND, "Landlord not found");
	}

	if (landlord.status === UserStatus.BLOCKED) {
		throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
	}

	if (!landlord.profile?.phoneNumber?.trim()) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Please add a phone number to your profile before creating a listing so tenants can contact you directly.",
		);
	}

	if (!files || files.length === 0) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Please upload at least one property image",
		);
	}

	const uploadResults = await Promise.all(
		files.map((file) => uploadBufferToCloudinary(file.buffer)),
	);

	const imageUrls = uploadResults.map((res) => res.secure_url);
	const mapLocationData = parseMapLocation(payload);

	const newListing = await prisma.listing.create({
		data: {
			landlordId,
			title: payload.title,
			description: payload.description,
			location: payload.location,
			city: payload.city,
			...mapLocationData,
			rentAmount: Number(payload.rentAmount),
			roomType: payload.roomType,
			...(payload.preferredGender && {
				preferredGender: payload.preferredGender,
			}),
			amenities: payload.amenities ?? [],
			images: imageUrls,
			availableFrom: new Date(payload.availableFrom),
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
							isIdentityVerified: true,
						},
					},
				},
			},
		},
	});

	return newListing;
};

const getMyListings = async (
	landlordId: string,
	query: IGetMyListingsQuery,
) => {
	const {
		searchTerm,
		status,
		roomType,
		city,
		page = "1",
		limit = "10",
		sortBy = "createdAt",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const andConditions: Prisma.ListingWhereInput[] = [{ landlordId }];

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

	if (roomType) {
		if (!Object.values(RoomType).includes(roomType)) {
			throw new AppError(httpStatus.BAD_REQUEST, "Invalid roomType filter");
		}
		andConditions.push({ roomType });
	}

	if (city) {
		andConditions.push({
			city: { contains: city, mode: "insensitive" },
		});
	}

	const whereConditions: Prisma.ListingWhereInput = { AND: andConditions };

	const allowedSortFields = [
		"createdAt",
		"updatedAt",
		"rentAmount",
		"availableFrom",
		"title",
	];
	const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [listings, total] = await Promise.all([
		prisma.listing.findMany({
			where: whereConditions,
			skip,
			take: limitNumber,
			orderBy: {
				[safeSortBy]: safeSortOrder,
			},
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

const getSingleMyListing = async (landlordId: string, listingId: string) => {
	const listing = await prisma.listing.findUnique({
		where: {
			id: listingId,
		},
		include: {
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
	});

	if (!listing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (listing.landlordId !== landlordId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to view this listing's private details",
		);
	}

	return listing;
};

const updateListing = async (
	landlordId: string,
	listingId: string,
	payload: IUpdateListingPayload,
) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (existingListing.landlordId !== landlordId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to update this listing",
		);
	}

	const { availableFrom, latitude, longitude, googleMapUrl, ...restPayload } =
		payload;

	const mapLocationData = parseMapLocation({
		latitude,
		longitude,
		googleMapUrl,
	});

	const updatedListing = await prisma.listing.update({
		where: { id: listingId },
		data: {
			...restPayload,
			...mapLocationData,
			...(availableFrom !== undefined && {
				availableFrom: new Date(availableFrom),
			}),
		},
		include: {
			landlord: {
				select: {
					id: true,
					name: true,
					email: true,
					avatar: true,
				},
			},
		},
	});

	return updatedListing;
};

const extractCloudinaryPublicId = (imageUrl: string): string | null => {
	const match = imageUrl.match(/\/upload\/(?:v\d+\/)?(.+)\.[a-zA-Z0-9]+$/);
	return match?.[1] ?? null;
};

const updateListingImages = async (
	landlordId: string,
	listingId: string,
	payload: IUpdateListingImagesPayload,
	newFiles: Express.Multer.File[],
) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (existingListing.landlordId !== landlordId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to update images for this listing",
		);
	}

	const removeSet = new Set(payload.removeImages ?? []);

	if (removeSet.size === 0 && newFiles.length === 0) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Provide new images to upload or existing image URLs to remove",
		);
	}

	const remainingImages = existingListing.images.filter(
		(url) => !removeSet.has(url),
	);

	const finalImageCount = remainingImages.length + newFiles.length;

	if (finalImageCount === 0) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"A listing must have at least one image",
		);
	}

	if (finalImageCount > 5) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			`Maximum 5 images allowed per listing (current remaining: ${remainingImages.length}, uploading: ${newFiles.length})`,
		);
	}

	const uploadResults = await Promise.all(
		newFiles.map((file) => uploadBufferToCloudinary(file.buffer)),
	);
	const newlyUploadedUrls = uploadResults.map((res) => res.secure_url);

	const updatedListing = await prisma.listing.update({
		where: { id: listingId },
		data: {
			images: [...remainingImages, ...newlyUploadedUrls],
		},
	});

	// Clean up removed images from Cloudinary in the background
	const urlsActuallyRemoved = existingListing.images.filter((url) =>
		removeSet.has(url),
	);

	if (urlsActuallyRemoved.length > 0) {
		await Promise.allSettled(
			urlsActuallyRemoved.map((url) => {
				const publicId = extractCloudinaryPublicId(url);
				return publicId
					? cloudinary.uploader.destroy(publicId)
					: Promise.resolve();
			}),
		);
	}

	return updatedListing;
};

const updateListingStatus = async (
	landlordId: string,
	listingId: string,
	payload: IUpdateListingStatusPayload,
) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (existingListing.landlordId !== landlordId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to change this listing's status",
		);
	}

	if (existingListing.status === ListingStatus.PENDING_VERIFICATION) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Cannot change status while the listing is pending admin verification",
		);
	}

	if (existingListing.status === ListingStatus.BLOCKED) {
		throw new AppError(
			httpStatus.BAD_REQUEST,
			"Cannot change status of a blocked listing",
		);
	}

	const updatedListing = await prisma.listing.update({
		where: { id: listingId },
		data: {
			status: payload.status,
		},
	});

	return updatedListing;
};

const deleteListing = async (landlordId: string, listingId: string) => {
	const existingListing = await prisma.listing.findUnique({
		where: { id: listingId },
	});

	if (!existingListing) {
		throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
	}

	if (existingListing.landlordId !== landlordId) {
		throw new AppError(
			httpStatus.FORBIDDEN,
			"You are not authorized to delete this listing",
		);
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

const getLandlordDashboardStats = async (landlordId: string) => {
	const [listingsByStatus, totalReviews, recentListings] = await Promise.all([
		prisma.listing.groupBy({
			by: ["status"],
			where: { landlordId },
			_count: { id: true },
		}),
		prisma.review.count({
			where: {
				listing: { landlordId },
			},
		}),
		prisma.listing.findMany({
			where: { landlordId },
			take: 5,
			orderBy: { createdAt: "desc" },
			select: {
				id: true,
				title: true,
				location: true,
				rentAmount: true,
				status: true,
				createdAt: true,
				_count: {
					select: {
						reviews: true,
					},
				},
			},
		}),
	]);

	const listingCounts: Record<ListingStatus, number> & { total: number } = {
		total: 0,
		AVAILABLE: 0,
		OCCUPIED: 0,
		PENDING_VERIFICATION: 0,
		BLOCKED: 0,
	};

	for (const item of listingsByStatus) {
		listingCounts[item.status] = item._count.id;
		listingCounts.total += item._count.id;
	}

	return {
		listings: listingCounts,
		totalReviews,
		recentListings,
	};
};

const getMyPayments = async (
	landlordId: string,
	query: Record<string, unknown>,
) => {
	const {
		status,
		listingId,
		page = "1",
		limit = "10",
		sortOrder = "desc",
	} = query;

	const pageNumber = Math.max(1, Number(page) || 1);
	const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
	const skip = (pageNumber - 1) * limitNumber;

	const whereConditions: {
		landlordId: string;
		status?: PaymentStatus;
		listingId?: string;
	} = {
		landlordId,
	};

	if (
		status &&
		Object.values(PaymentStatus).includes(status as PaymentStatus)
	) {
		whereConditions.status = status as PaymentStatus;
	}

	if (listingId) {
		whereConditions.listingId = String(listingId);
	}

	const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

	const [payments, total] = await Promise.all([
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
	]);

	return {
		meta: {
			page: pageNumber,
			limit: limitNumber,
			total,
			totalPages: Math.ceil(total / limitNumber),
		},
		data: payments,
	};
};

export const landlordService = {
	createListing,
	getMyListings,
	getSingleMyListing,
	updateListing,
	updateListingImages,
	updateListingStatus,
	deleteListing,
	getLandlordDashboardStats,
	getMyPayments,
};
