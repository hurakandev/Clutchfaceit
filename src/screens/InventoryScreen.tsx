// Скелет раздела «Инвентарь». Функциональность наполняется позже:
// скины, кейсы, награды за турниры (модуль premium — по ТЗ последний этап).
import { Card, Chip, ComingSoon, EmptyState, ListRow, ScreenHeader } from '../components/ui';

export default function InventoryScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <ScreenHeader title="Инвентарь" onBack={onBack} right={<Chip color="#22C55E">0 предметов</Chip>} />

      <Card head="Оружие и скины">
        <EmptyState icon="🎮" title="Коллекция пуста" hint="Скины, кейсы и награды появятся здесь" />
      </Card>

      <Card head="Награды за турниры">
        <ListRow left="Призы" right="Скоро" />
        <ListRow left="История наград" right="Скоро" />
        <ComingSoon>Модуль premium — последний этап по ТЗ.</ComingSoon>
      </Card>

      <Card head="Коллекции">
        <p className="muted small">
          Структура готова: сюда лягут карточки предметов, фильтры и сортировка.
        </p>
      </Card>
    </div>
  );
}