import httpStatus from "http-status";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";
import { IUpdateProfilePayload } from "./user.interface";
import { UserStatus } from "../../../generated/prisma/enums";

const uploadProfileImage = async (buffer: Buffer, userId: string) => {
    const currentUser = await prisma.user.findUnique({
        where: {
            id: userId,
        },
        select: {
            avatarPublicId: true,
            avatar: true,
        },
    });

    if (!currentUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    const cloudinaryResult = await new Promise<UploadApiResponse>(
        (resolve, reject) => {
            cloudinary.uploader
                .upload_stream(
                    {
                        folder: "sublethub/avatars",
                        resource_type: "image",
                        transformation: [
                            { width: 500, height: 500, crop: "limit" },
                            { quality: "auto", fetch_format: "auto" },
                        ],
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
        },
    );

    const updatedUser = await prisma.user.update({
        where: {
            id: userId,
        },
        data: {
            avatar: cloudinaryResult.secure_url,
            avatarPublicId: cloudinaryResult.public_id,
        },
        omit: {
            password: true,
        },
        include: {
            profile: true,
        },
    });

    if (currentUser.avatarPublicId) {
        try {
            await cloudinary.uploader.destroy(currentUser.avatarPublicId);
        } catch (err) {
            console.error("Old avatar delete failed:", err);
        }
    }

    return updatedUser;
};

const deleteProfileImage = async (userId: string) => {
    const currentUser = await prisma.user.findUnique({
        where: {
            id: userId,
        },
        select: {
            id: true,
            avatar: true,
            avatarPublicId: true,
        },
    });

    if (!currentUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    if (!currentUser.avatar && !currentUser.avatarPublicId) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            "No profile image found to remove",
        );
    }

    if (currentUser.avatarPublicId) {
        try {
            await cloudinary.uploader.destroy(currentUser.avatarPublicId);
        } catch (error) {
            console.error("Failed to delete image from Cloudinary:", error);
        }
    }

    const updatedUser = await prisma.user.update({
        where: {
            id: userId,
        },
        data: {
            avatar: "",
            avatarPublicId: "",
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

const updateMyProfile = async (
    userId: string,
    payload: IUpdateProfilePayload,
) => {
    const existingUser = await prisma.user.findUnique({
        where: { id: userId },
    });

    if (!existingUser) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    if (existingUser.status === UserStatus.BLOCKED) {
        throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
    }

    // Check unique phoneNumber conflict before updating
    if (payload.phoneNumber) {
        const phoneInUse = await prisma.profile.findFirst({
            where: {
                phoneNumber: payload.phoneNumber,
                NOT: { userId },
            },
        });

        if (phoneInUse) {
            throw new AppError(
                httpStatus.CONFLICT,
                "This phone number is already registered with another account",
            );
        }
    }

    if (payload.nidOrPassportNumber) {
        const nidInUse = await prisma.profile.findFirst({
            where: {
                nidOrPassportNumber: payload.nidOrPassportNumber,
                NOT: { userId },
            },
        });

        if (nidInUse) {
            throw new AppError(
                httpStatus.CONFLICT,
                "This NID or Passport number is already registered with another account",
            );
        }
    }

    const { name, dateOfBirth, ...restProfileFields } = payload;

    const profileData = {
        ...restProfileFields,
        ...(dateOfBirth !== undefined && { dateOfBirth: new Date(dateOfBirth) }),
    };

    const hasProfileUpdates = Object.keys(profileData).length > 0;

    const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
            ...(name !== undefined && { name }),
            ...(hasProfileUpdates && {
                profile: {
                    upsert: {
                        create: {
                            ...profileData,
                        },
                        update: {
                            ...profileData,
                        },
                    },
                },
            }),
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

export const userService = {
    uploadProfileImage,
    deleteProfileImage,
    updateMyProfile
};
