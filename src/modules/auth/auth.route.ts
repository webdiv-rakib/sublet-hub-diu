import { Router } from "express";
import { authController } from "./auth.controller";


const router = Router();

router.post('/register', authController.registerUser);
router.post('/login', authController.loginUser);
// router.get('/me', auth(Role.ADMIN, Role.LANDLORD, Role.TENANT), authController.getMe);
// router.post('/refresh-token', authController.refreshToken);

export const authRoutes = router;