import bcrypt from "bcryptjs";
import { AuthProvider, Gender, Role, UserStatus } from "../../generated/prisma/enums";
import { prisma } from "../lib/prisma";
import config from "../config";

export const seedUsers = async () => {
    try {
        const saltRounds = Number(config.bcrypt_salt_rounds) || 12;

        // 1. Seed ADMIN
        const adminEmail = (config.super_admin_email || "admin@sublethub.com").trim().toLowerCase();
        const adminName = config.super_admin_name || "SubletHub Admin";
        const adminPassword = config.super_admin_password || "Admin@123456";

        const existingAdmin = await prisma.user.findUnique({
            where: { email: adminEmail },
        });

        if (!existingAdmin) {
            const hashedAdminPassword = await bcrypt.hash(adminPassword, saltRounds);
            await prisma.user.create({
                data: {
                    name: adminName,
                    email: adminEmail,
                    password: hashedAdminPassword,
                    role: Role.ADMIN,
                    status: UserStatus.ACTIVE,
                    authProvider: AuthProvider.CREDENTIAL,
                    isEmailVerified: true,
                    profile: {
                        create: {
                            phoneNumber: "+8801700000001",
                            bio: "Platform Administrator for SubletHub",
                            gender: Gender.MALE,
                            occupation: "System Administrator",
                            isIdentityVerified: true,
                        },
                    },
                },
            });
            console.log(`Admin seeded: ${adminEmail}`);
        } else {
            console.log("Admin already exists");
        }

        // 2. Seed Demo LANDLORD
        const landlordEmail = "landlord@sublethub.com";
        const existingLandlord = await prisma.user.findUnique({
            where: { email: landlordEmail },
        });

        if (!existingLandlord) {
            const hashedLandlordPassword = await bcrypt.hash("Landlord@123", saltRounds);
            await prisma.user.create({
                data: {
                    name: "Nusrat Jahan",
                    email: landlordEmail,
                    password: hashedLandlordPassword,
                    role: Role.LANDLORD,
                    status: UserStatus.ACTIVE,
                    authProvider: AuthProvider.CREDENTIAL,
                    isEmailVerified: true,
                    profile: {
                        create: {
                            phoneNumber: "+8801700000002",
                            bio: "Verified property owner offering student-friendly rooms near Ashulia & Uttara.",
                            gender: Gender.FEMALE,
                            address: "Sector 10, Uttara, Dhaka",
                            occupation: "Property Owner",
                            nidOrPassportNumber: "NID-1992045871",
                            isIdentityVerified: true,
                            emergencyContact: "+8801800000002",
                        },
                    },
                },
            });
            console.log(`Landlord seeded: ${landlordEmail}`);
        } else {
            console.log("Landlord already exists");
        }

        // 3. Seed Demo TENANT
        const tenantEmail = "tenant@sublethub.com";
        const existingTenant = await prisma.user.findUnique({
            where: { email: tenantEmail },
        });

        if (!existingTenant) {
            const hashedTenantPassword = await bcrypt.hash("Tenant@123", saltRounds);
            await prisma.user.create({
                data: {
                    name: "Tariqul Islam",
                    email: tenantEmail,
                    password: hashedTenantPassword,
                    role: Role.TENANT,
                    status: UserStatus.ACTIVE,
                    authProvider: AuthProvider.CREDENTIAL,
                    isEmailVerified: true,
                    profile: {
                        create: {
                            phoneNumber: "+8801700000003",
                            bio: "Graduate student looking for a quiet single room or shared flat.",
                            gender: Gender.MALE,
                            address: "Dattapara, Ashulia, Savar",
                            occupation: "Data Science Graduate Student",
                            nidOrPassportNumber: "NID-2001098432",
                            isIdentityVerified: true,
                            emergencyContact: "+8801800000003",
                        },
                    },
                },
            });
            console.log(`Tenant seeded: ${tenantEmail}`);
        } else {
            console.log("Tenant already exists");
        }
    } catch (error) {
        console.error("Error seeding demo users:", error);
    }
};