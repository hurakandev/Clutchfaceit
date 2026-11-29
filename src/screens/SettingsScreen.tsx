// Скелет раздела «Настройки». Наполняется позже: уведомления, язык, тема, приватность.
import { Card, Chip, ListRow, ScreenHeader } from '../components/ui';

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <ScreenHeader title="Настройки" onBack={onBack} />

      <Card head="Уведомления">
        <ListRow left="Матчи и приглашения" right="Вкл · скоро" />
        <ListRow left="Личные сообщения" right="Вкл · скоро" />
        <ListRow left="Новости и турниры" right="Выкл · скоро" />
      </Card>

      <Card head="Интерфейс">
        <ListRow left="Язык" right={<Chip>Русский</Chip>} />
        <ListRow left="Тема оформления" right={<Chip>Тёмная</Chip>} />
      </Card>

      <Card head="Приватность">
        <ListRow left="Видимость профиля" right="Скоро" />
        <ListRow left="Статистика и друзья" right="Скоро" />
      </Card>
    </div>
  );
}