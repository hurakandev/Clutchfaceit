// Скелет раздела «Поддержка». Наполняется позже: FAQ, обращения, чат с поддержкой.
import { Card, ComingSoon, EmptyState, ListRow, ScreenHeader } from '../components/ui';

const FAQ = [
  'Как устроен рейтинг и ELO?',
  'Что делать при споре по результату?',
  'Как попасть в LOW KARMA очередь?',
  'Как пригласить друзей в пати?',
];

export default function SupportScreen({ onBack }: { onBack: () => void }) {
  return (
    <div className="screen">
      <ScreenHeader title="Поддержка" onBack={onBack} />

      <Card head="Связь с нами">
        <ListRow left="Написать в поддержку" right="Скоро" />
        <ComingSoon>Форма обращения и чат появятся позже.</ComingSoon>
      </Card>

      <Card head="Частые вопросы">
        {FAQ.map((q) => (
          <ListRow key={q} left={q} right="›" />
        ))}
        <EmptyState icon="?" title="База знаний заполняется" hint="Ответы появятся по мере развития платформы" />
      </Card>
    </div>
  );
}