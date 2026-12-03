import httpStatus from "http-status";
import type { UploadApiResponse } from "cloudinary";
import { cloudinary } from "../../lib/cloudinary";
import { prisma } from "../../lib/prisma";
import { UserStatus } from "../../../generated/prisma/enums";
import { ICreateListingPayload } from "./landlord.interface";
import { AppError } from "../../utils/AppError";

const uploadBufferToCloudinary = (buffer: Buffer): Promise<UploadApiResponse> => {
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

export const landlordService = {
    createListing,
};