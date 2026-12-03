import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { IGetAllUsersQuery, IUpdateUserStatusPayload, IVerifyUserIdentityPayload } from "./admin.interface";
import { AppError } from "../../utils/AppError";
import { Prisma } from "../../../generated/prisma/browser";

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
        andConditions.push({ role });
    }

    if (status) {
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

export const adminService = {
    verifyUserIdentity,
    updateUserStatus,
    getAllUsers
};