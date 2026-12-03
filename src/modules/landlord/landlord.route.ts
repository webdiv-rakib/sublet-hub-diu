import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { upload } from "../../lib/multer";
import { landlordController } from "./landloard.controller";


const router = Router();

router.post(
    "/listings",
    auth(Role.LANDLORD),
    upload.array("images", 5),
    landlordController.createListing,
);

router.get(
    "/listings",
    auth(Role.LANDLORD),
    landlordController.getMyListings,
);

export const landlordRoutes = router;