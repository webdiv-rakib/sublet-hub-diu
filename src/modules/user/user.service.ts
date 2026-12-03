import httpStatus from "http-status";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/AppError";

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

export const userService = {
    uploadProfileImage,
};
