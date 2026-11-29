-- Кастомизация профиля: аватар, баннер, описание (ТЗ п. 5.1).
ALTER TABLE "users" ADD COLUMN "avatarUploadId" TEXT;
ALTER TABLE "users" ADD COLUMN "bannerUploadId" TEXT;
ALTER TABLE "users" ADD COLUMN "bio" TEXT;