import { Router } from "express";
import { auth } from "../../middlewares/auth";
import { Role } from "../../../generated/prisma/enums";
import { validateRequest } from "../../middlewares/validateRequest";
import { adminValidation } from "./admin.validation";
import { adminController } from "./admin.controller";

const router = Router();

router.patch(
    "/users/:userId/verify-identity",
    auth(Role.ADMIN),
    validateRequest(adminValidation.verifyUserIdentityZodSchema),
    adminController.verifyUserIdentity,
);

export const adminRoutes = router;