/*
  Warnings:

  - You are about to drop the `payments` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `rental_applications` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "payments" DROP CONSTRAINT "payments_applicationId_fkey";

-- DropForeignKey
ALTER TABLE "payments" DROP CONSTRAINT "payments_tenantId_fkey";

-- DropForeignKey
ALTER TABLE "rental_applications" DROP CONSTRAINT "rental_applications_listingId_fkey";

-- DropForeignKey
ALTER TABLE "rental_applications" DROP CONSTRAINT "rental_applications_tenantId_fkey";

-- DropTable
DROP TABLE "payments";

-- DropTable
DROP TABLE "rental_applications";

-- DropEnum
DROP TYPE "ApplicationStatus";

-- DropEnum
DROP TYPE "PaymentStatus";
