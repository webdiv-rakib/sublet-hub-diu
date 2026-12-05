import httpStatus from "http-status";
import { Prisma } from "../../../generated/prisma/client";
import { ListingStatus } from "../../../generated/prisma/enums";
import { prisma } from "../../lib/prisma";
import { IGetPublicListingsQuery } from "./listing.interface";
import { AppError } from "../../utils/AppError";

const getAllPublicListings = async (query: IGetPublicListingsQuery) => {
    const {
        searchTerm,
        city,
        roomType,
        preferredGender,
        minRent,
        maxRent,
        availableFrom,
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
        andConditions.push({ roomType });
    }

    if (preferredGender) {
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
            orderBy: {
                [safeSortBy]: safeSortOrder,
            },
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

const getSinglePublicListing = async (listingId: string) => {
    const listing = await prisma.listing.findUnique({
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
    });

    if (
        !listing ||
        listing.status === ListingStatus.PENDING_VERIFICATION ||
        listing.status === ListingStatus.BLOCKED
    ) {
        throw new AppError(httpStatus.NOT_FOUND, "Listing not found");
    }

    return listing;
};

export const listingService = {
    getAllPublicListings,
    getSinglePublicListing,
};