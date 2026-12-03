import httpStatus from "http-status";
import { prisma } from "../../lib/prisma";
import { IVerifyUserIdentityPayload } from "./admin.interface";
import { AppError } from "../../utils/AppError";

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

export const adminService = {
    verifyUserIdentity,
};