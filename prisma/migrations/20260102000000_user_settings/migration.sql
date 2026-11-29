-- AlterTable: пользовательские настройки (уведомления, язык, тема).
ALTER TABLE `users` ADD COLUMN `settings` JSON NULL;
ALTER TABLE `users` ADD COLUMN `items` JSON NULL;
