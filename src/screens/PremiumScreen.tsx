// Скелет раздела «Премиум». Функциональность наполняется позже: подписка, скины, бонусы.
import { Card, Chip, ComingSoon, EmptyState, ScreenHeader } from '../components/ui';

const PERKS = [
  { title: 'Приоритет в очереди', hint: 'Меньше ожидания на поиске матча' },
  { title: 'Эксклюзивные скины', hint: 'Награды и оформление профиля' },
  { title: 'Расширенная статистика', hint: 'Глубже история и метрики' },
  { title: 'Без рекламы', hint: 'Чистый интерфейс' },
];

export default function PremiumScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <ScreenHeader title="Премиум" onBack={onBack} right={<Chip color="#f97316">CLUTCH+</Chip>} />

      <Card head="Подписка">
        <ComingSoon>Премиум-подписка станет доступна позже.</ComingSoon>
        <div style={{ marginTop: 12 }}>
          <EmptyState icon="★" title="Тарифы появятся здесь" hint="Месяц / сезон / разовые бонусы" />
        </div>
      </Card>

      <Card head="Что даёт Премиум">
        {PERKS.map((perk) => (
          <div key={perk.title} className="list-row">
            <span>
              <strong>{perk.title}</strong>
              <div className="muted tiny">{perk.hint}</div>
            </span>
            <span className="muted">Скоро</span>
          </div>
        ))}
      </Card>
    </div>
  );
}