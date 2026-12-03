-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatarPublicId" TEXT DEFAULT '',
ALTER COLUMN "avatar" SET DEFAULT '';
