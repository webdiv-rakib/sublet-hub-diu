import httpStatus from 'http-status';
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma";
import { ILoginUserPayload, IRegisterUserPayload, IRequestUser } from "./auth.interface";
import config from "../../config";
import { Role, UserStatus } from "../../../generated/prisma/enums";
import { jwtUtils } from '../../utils/jwt';
import { JwtPayload, SignOptions } from 'jsonwebtoken';
import { AppError } from "../../utils/AppError";

const registerUser = async (payload: IRegisterUserPayload) => {
    const { name, password, role, phoneNumber, gender, occupation } = payload;
    const email = payload.email.trim().toLowerCase();

    // Block direct ADMIN registration
    if (role && role !== Role.TENANT && role !== Role.LANDLORD) {
        throw new AppError(403, 'You can only register as a TENANT or LANDLORD');
    }

    const isUserExists = await prisma.user.findUnique({
        where: { email },
    });

    if (isUserExists) {
        throw new AppError(409, 'User with this email already exists');
    }

    const hashedPassword = await bcrypt.hash(
        password,
        Number(config.bcrypt_salt_rounds)
    );

    const createdUser = await prisma.user.create({
        data: {
            name,
            email,
            password: hashedPassword,
            role: role || Role.TENANT,
            status: UserStatus.ACTIVE,
            isEmailVerified: false,
            profile: {
                create: {
                    ...(phoneNumber && { phoneNumber }),
                    ...(gender && { gender }),
                    ...(occupation && { occupation }),
                },
            },
        },
        omit: { password: true },
        include: { profile: true },
    });

    const { profile, ...user } = createdUser;

    const jwtPayload = {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
    };

    const accessToken = jwtUtils.createToken(
        jwtPayload,
        config.jwt_access_secret,
        config.jwt_access_expires_in as SignOptions
    );
    const refreshToken = jwtUtils.createToken(
        jwtPayload,
        config.jwt_refresh_secret,
        config.jwt_refresh_expires_in as SignOptions
    );

    return {
        user,
        profile,
        accessToken,
        refreshToken,
    };
};

const loginUser = async (payload: ILoginUserPayload) => {
    const { password } = payload;
    const email = payload.email.trim().toLowerCase();

    const user = await prisma.user.findUnique({
        where: { email },
        include: { profile: true },
    });

    if (!user) {
        throw new AppError(httpStatus.NOT_FOUND, 'User not found');
    }

    if (user.status === UserStatus.BLOCKED) {
        throw new AppError(httpStatus.FORBIDDEN, 'Your account has been blocked');
    }

    // Handle accounts created via GCP Google OAuth that have no local password set
    if (!user.password) {
        throw new AppError(
            httpStatus.BAD_REQUEST,
            'This account uses Google Sign-In. Please log in with Google.'
        );
    }

    const isPasswordMatched = await bcrypt.compare(password, user.password);
    if (!isPasswordMatched) {
        throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid email or password');
    }

    const jwtPayload = {
        userId: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
    };

    const accessToken = jwtUtils.createToken(
        jwtPayload,
        config.jwt_access_secret,
        config.jwt_access_expires_in as SignOptions
    );

    const refreshToken = jwtUtils.createToken(
        jwtPayload,
        config.jwt_refresh_secret,
        config.jwt_refresh_expires_in as SignOptions
    );

    // Strip password before returning user data
    const { password: _, ...userWithoutPassword } = user;

    return {
        accessToken,
        refreshToken,
        user: userWithoutPassword,
    };
};

// const getMe = async (user: IRequestUser) => {
//     const isUserExists = await prisma.user.findUnique({
//         where: {
//             id: user.userId
//         },
//         include: {
//             patient: true
//         },
//         omit: {
//             password: true
//         }
//     });
//     if (!isUserExists) {
//         throw new Error('User not found')
//     };
//     return isUserExists
// };

// const refreshToken = async (token: string) => {
//     const verifiedRefreshToken = jwtUtils.verifyToken(token, config.jwt_refresh_secret)

//     if (!verifiedRefreshToken.success || !verifiedRefreshToken.data) {
//         throw new Error(config.node_env === 'development' ? verifiedRefreshToken.error : 'Invalid refresh token')
//     }

//     const data = verifiedRefreshToken.data as JwtPayload

//     const user = await prisma.user.findUnique({
//         where: { id: data.userId },
//     })

//     if (!user || user.isDeleted || user.status !== UserStatus.ACTIVE) {
//         throw new Error('User is inactive or not found')
//     }

//     const jwtPayload = {
//         userId: user.id,
//         name: user.name,
//         email: user.email,
//         role: user.role
//     }

//     const accessToken = jwtUtils.createToken(
//         jwtPayload,
//         config.jwt_access_secret,
//         config.jwt_access_expires_in as SignOptions
//     );

//     const refreshToken = jwtUtils.createToken(
//         jwtPayload,
//         config.jwt_refresh_secret,
//         config.jwt_refresh_expires_in as SignOptions
//     );

//     return {
//         accessToken,
//         refreshToken
//     }
// }


export const authService = {
    registerUser,
    loginUser,
    // getMe,
    // refreshToken
}