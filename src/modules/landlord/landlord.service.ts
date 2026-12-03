import httpStatus from "http-status";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { ApplicationStatus, ListingStatus, PaymentStatus, UserStatus } from "../../../generated/prisma/enums";
import type {
    ICreateListingPayload,
    IGetMyListingsQuery,
    IGetReceivedApplicationsQuery,
    IUpdateApplicationStatusPayload,
    IUpdateListingImagesPayload,
    IUpdateListingPayload,
    IUpdateListingStatusPayload,
} from "./landlord.interface";
import { AppError } from "../../utils/AppError";
import type { Prisma } from "../../../generated/prisma/browser";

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

const createListing = async (
    landlordId: string,
    payload: ICreateListingPayload,
    files: Express.Multer.File[],
) => {
    const landlord = await prisma.user.findUnique({
        where: { id: landlordId },
    });

    if (!landlord) {
        throw new AppError(httpStatus.NOT_FOUND, "Landlord not found");
    }

    if (landlord.status === UserStatus.BLOCKED) {
        throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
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

    const newListing = await prisma.listing.create({
        data: {
            landlordId,
            title: payload.title,
            description: payload.description,
            location: payload.location,
            city: payload.city,
            rentAmount: Number(payload.rentAmount),
            depositAmount: Number(payload.depositAmount),
            roomType: payload.roomType,
            ...(payload.preferredGender && {
                preferredGender: payload.preferredGender,
            }),
            amenities: payload.amenities,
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
        andConditions.push({ status });
    }

    if (roomType) {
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
                        applications: true,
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
            applications: {
                orderBy: {
                    createdAt: "desc",
                },
                include: {
                    tenant: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            avatar: true,
                            profile: {
                                select: {
                                    phoneNumber: true,
                                    gender: true,
                                    occupation: true,
                                    bio: true,
                                    isIdentityVerified: true,
                                },
                            },
                        },
                    },
                    payment: true,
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
                    applications: true,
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

    const { availableFrom, ...restPayload } = payload;

    const updatedListing = await prisma.listing.update({
        where: { id: listingId },
        data: {
            ...restPayload,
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
        include: {
            applications: {
                where: {
                    status: {
                        in: [ApplicationStatus.PENDING, ApplicationStatus.APPROVED],
                    },
                },
                select: {
                    id: true,
                    status: true,
                },
            },
        },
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

    if (existingListing.applications.length > 0) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "Cannot delete listing while it has pending or approved rental applications. Resolve or reject them first.",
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

const getReceivedApplications = async (
    landlordId: string,
    query: IGetReceivedApplicationsQuery,
) => {
    const {
        searchTerm,
        status,
        listingId,
        page = "1",
        limit = "10",
        sortBy = "createdAt",
        sortOrder = "desc",
    } = query;

    const pageNumber = Math.max(1, Number(page) || 1);
    const limitNumber = Math.min(100, Math.max(1, Number(limit) || 10));
    const skip = (pageNumber - 1) * limitNumber;

    const andConditions: Prisma.RentalApplicationWhereInput[] = [
        {
            listing: {
                landlordId,
            },
        },
    ];

    if (status) {
        andConditions.push({ status });
    }

    if (listingId) {
        andConditions.push({ listingId });
    }

    if (searchTerm) {
        andConditions.push({
            OR: [
                {
                    tenant: {
                        name: { contains: searchTerm, mode: "insensitive" },
                    },
                },
                {
                    tenant: {
                        email: { contains: searchTerm, mode: "insensitive" },
                    },
                },
                {
                    listing: {
                        title: { contains: searchTerm, mode: "insensitive" },
                    },
                },
            ],
        });
    }

    const whereConditions: Prisma.RentalApplicationWhereInput = {
        AND: andConditions,
    };

    const allowedSortFields = ["createdAt", "updatedAt", "moveInDate"];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
    const safeSortOrder = sortOrder === "asc" ? "asc" : "desc";

    const [applications, total] = await Promise.all([
        prisma.rentalApplication.findMany({
            where: whereConditions,
            skip,
            take: limitNumber,
            orderBy: {
                [safeSortBy]: safeSortOrder,
            },
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        city: true,
                        location: true,
                        rentAmount: true,
                        depositAmount: true,
                        roomType: true,
                        status: true,
                        images: true,
                    },
                },
                tenant: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatar: true,
                        profile: {
                            select: {
                                phoneNumber: true,
                                gender: true,
                                occupation: true,
                                bio: true,
                                isIdentityVerified: true,
                            },
                        },
                    },
                },
                payment: true,
            },
        }),
        prisma.rentalApplication.count({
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
        data: applications,
    };
};

const updateApplicationStatus = async (
    landlordId: string,
    applicationId: string,
    payload: IUpdateApplicationStatusPayload,
) => {
    const existingApplication = await prisma.rentalApplication.findUnique({
        where: { id: applicationId },
        include: {
            listing: {
                select: {
                    id: true,
                    title: true,
                    landlordId: true,
                    status: true,
                },
            },
        },
    });

    if (!existingApplication) {
        throw new AppError(httpStatus.NOT_FOUND, "Rental application not found");
    }

    if (existingApplication.listing.landlordId !== landlordId) {
        throw new AppError(
            httpStatus.FORBIDDEN,
            "You are not authorized to manage this rental application",
        );
    }

    if (existingApplication.status !== ApplicationStatus.PENDING) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            `Cannot update status because this application is already ${existingApplication.status}`,
        );
    }

    if (
        payload.status === ApplicationStatus.APPROVED &&
        existingApplication.listing.status !== ListingStatus.AVAILABLE
    ) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            `Cannot approve application because the listing is currently ${existingApplication.listing.status}`,
        );
    }

    const updatedApplication = await prisma.rentalApplication.update({
        where: { id: applicationId },
        data: {
            status: payload.status,
        },
        include: {
            listing: {
                select: {
                    id: true,
                    title: true,
                    location: true,
                    city: true,
                    rentAmount: true,
                    depositAmount: true,
                    status: true,
                },
            },
            tenant: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    avatar: true,
                },
            },
        },
    });

    return updatedApplication;
};

const getLandlordDashboardStats = async (landlordId: string) => {
    const [
        listingsByStatus,
        applicationsByStatus,
        earningsAggregate,
        recentApplications,
    ] = await Promise.all([
        prisma.listing.groupBy({
            by: ["status"],
            where: { landlordId },
            _count: { id: true },
        }),
        prisma.rentalApplication.groupBy({
            by: ["status"],
            where: {
                listing: { landlordId },
            },
            _count: { id: true },
        }),
        prisma.payment.aggregate({
            where: {
                paymentStatus: PaymentStatus.PAID,
                application: {
                    listing: { landlordId },
                },
            },
            _sum: { amount: true },
            _count: { id: true },
        }),
        prisma.rentalApplication.findMany({
            where: {
                listing: { landlordId },
            },
            take: 5,
            orderBy: { createdAt: "desc" },
            include: {
                listing: {
                    select: {
                        id: true,
                        title: true,
                        rentAmount: true,
                    },
                },
                tenant: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                        avatar: true,
                    },
                },
            },
        }),
    ]);

    const listingCounts = {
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

    const applicationCounts: Record<ApplicationStatus, number> & {
        total: number;
    } = {
        total: 0,
        PENDING: 0,
        APPROVED: 0,
        REJECTED: 0,
        CANCELLED: 0,
        CONFIRMED: 0,
    };

    for (const item of applicationsByStatus) {
        applicationCounts[item.status] = item._count.id;
        applicationCounts.total += item._count.id;
    }

    return {
        listings: listingCounts,
        applications: applicationCounts,
        earnings: {
            totalEarnings: earningsAggregate._sum.amount ?? 0,
            totalCompletedPayments: earningsAggregate._count.id,
        },
        recentApplications,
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
    getReceivedApplications,
    updateApplicationStatus,
    getLandlordDashboardStats
};
