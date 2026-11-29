-- AlterTable: пользовательские настройки (уведомления, язык, тема).
ALTER TABLE `users` ADD COLUMN `settings` JSON NULL;
