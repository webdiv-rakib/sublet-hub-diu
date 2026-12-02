import config from "../config";
import { v2 as Cloudinary, UploadApiResponse } from "cloudinary";
import multer from "multer";
import httpStatus from "http-status";
import { AppError } from "../utils/AppError";

Cloudinary.config({
    cloud_name: config.cloudinary_cloud_name,
    api_key: config.cloudinary_api_key,
    api_secret: config.cloudinary_api_secret,
});

export const cloudinary = Cloudinary;

// Set up Multer for handling file uploads in memory
const storage = multer.memoryStorage();

export const upload = multer({
    storage,
    limits: {
        fileSize: 2 * 1024 * 1024, // 2MB max size
    },
    fileFilter: (_req, file, cb) => {
        const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
        if (allowedMimeTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(
                new AppError(
                    httpStatus.BAD_REQUEST,
                    "Only JPEG, PNG, and WEBP image formats are allowed"
                )
            );
        }
    },
});

export const uploadToCloudinary = (
    fileBuffer: Buffer,
    folder = "sublethub/avatars"
): Promise<UploadApiResponse> => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                folder,
                resource_type: "image",
                transformation: [
                    { width: 500, height: 500, crop: "limit" },
                    { quality: "auto", fetch_format: "auto" },
                ],
            },
            (error, result) => {
                if (error || !result) {
                    return reject(error || new Error("Cloudinary upload failed"));
                }
                resolve(result);
            }
        );

        uploadStream.end(fileBuffer);
    });
};