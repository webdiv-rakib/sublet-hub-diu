import httpStatus from "http-status";
import { UserStatus } from "../../../generated/prisma/enums";
import { AppError } from "../../utils/AppError";
import { prisma } from "../../lib/prisma";
import { uploadToCloudinary } from "../../lib/cloudinary";

const updateUserAvatar = async (
    userId: string,
    file: Express.Multer.File | undefined
) => {
    if (!file) {
        throw new AppError(httpStatus.BAD_REQUEST, "Please upload an image file");
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
    });

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, "User not found");
    }

    if (user.status === UserStatus.BLOCKED) {
        throw new AppError(httpStatus.FORBIDDEN, "Your account has been blocked");
    }

    const cloudinaryResponse = await uploadToCloudinary(
        file.buffer,
        "sublethub/avatars"
    );

    const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
            avatar: cloudinaryResponse.secure_url,
        },
        omit: { password: true },
        include: { profile: true },
    });

    return updatedUser;
};

export const userService = {
    updateUserAvatar,
};