import multer from "multer";
import httpStatus from "http-status";
import { AppError } from "../utils/AppError";


const storage = multer.memoryStorage();

export const upload = multer({
    storage,
    limits: {
        fileSize: 2 * 1024 * 1024, // সর্বোচ্চ 2MB
    },
    fileFilter: (_req, file, cb) => {
        const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(
                new AppError(
                    httpStatus.BAD_REQUEST,
                    "Only JPG, JPEG, PNG, and WEBP images are allowed",
                ),
            );
        }
    },
});