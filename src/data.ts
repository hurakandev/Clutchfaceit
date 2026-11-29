export * from '../shared/rules';

export interface Tournament {
  id: string;
  title: string;
  mode: '5v5' | '1v1';
  status: 'REGISTRATION OPEN' | 'IN PROGRESS' | 'COMPLETED';
  prizeAmount: number;
  prizeType: 'STARS' | 'CASH' | 'REWARD_ITEM' | 'NONE';
  startsAt: string;
  capacity: 4 | 8 | 16 | 32;
  registered: number;
}

export const TOURNAMENTS: Tournament[] = [
  {
    id: 't1',
    title: 'Clutch Weekly Cup #12',
    mode: '5v5',
    status: 'REGISTRATION OPEN',
    prizeAmount: 15000,
    prizeType: 'STARS',
    startsAt: '2026-12-05T17:00:00Z',
    capacity: 8,
    registered: 5,
  },
  {
    id: 't2',
    title: 'Duel Masters',
    mode: '1v1',
    status: 'REGISTRATION OPEN',
    prizeAmount: 5000,
    prizeType: 'STARS',
    startsAt: '2026-12-01T16:00:00Z',
    capacity: 8,
    registered: 6,
  },
  {
    id: 't3',
    title: 'Winter Open',
    mode: '5v5',
    status: 'REGISTRATION OPEN',
    prizeAmount: 15000,
    prizeType: 'STARS',
    startsAt: '2026-12-03T15:00:00Z',
    capacity: 4,
    registered: 2,
  },
  {
    id: 't4',
    title: 'Night Duel Sprint',
    mode: '1v1',
    status: 'REGISTRATION OPEN',
    prizeAmount: 1000,
    prizeType: 'STARS',
    startsAt: '2026-11-30T19:00:00Z',
    capacity: 4,
    registered: 1,
  },
  {
    id: 't5',
    title: 'Autumn Major',
    mode: '5v5',
    status: 'IN PROGRESS',
    prizeAmount: 50000,
    prizeType: 'STARS',
    startsAt: '2026-11-27T15:00:00Z',
    capacity: 8,
    registered: 8,
  },
];

/** ТЗ п. 1.5: ровно 2 турнира REGISTRATION OPEN, по призу ↓, затем по дате старта ↑. */
export function featuredTournaments(list: Tournament[]): Tournament[] {
  return list
    .filter((t) => t.status === 'REGISTRATION OPEN')
    .sort((a, b) => b.prizeAmount - a.prizeAmount || Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .slice(0, 2);
}

export function formatPrize(t: Tournament): string {
  if (t.prizeType === 'NONE') return 'Без приза';
  const unit = t.prizeType === 'STARS' ? '★' : t.prizeType === 'CASH' ? '₽' : '';
  return `${t.prizeAmount.toLocaleString('ru-RU')} ${unit}`.trim();
}

export function formatDate(value: string | number): string {
  return new Date(value).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Живой обратный отсчёт до targetMs: «3д 4ч», «2ч 15м», «45с». */
export function countdownLabel(targetMs: number, nowMs: number): string {
  const diff = Math.max(0, targetMs - nowMs);
  const total = Math.floor(diff / 1000);
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (days > 0) return `${days}д ${hours}ч`;
  if (hours > 0) return `${hours}ч ${minutes}м`;
  if (minutes > 0) return `${minutes}м ${seconds}с`;
  return `${seconds}с`;
}

export interface FaqItem {
  q: string;
  a: string;
}

/** База знаний — реальные ответы из правил платформы (shared/rules + README). */
export const FAQ: FaqItem[] = [
  {
    q: 'Как устроен рейтинг и ELO?',
    a: 'Старт — 800 ELO. В 5v5 за результат даётся ±25, в 1v1 — ±15. Есть пол 100 ELO, защита от падения (FLOOR PROTECTION) и правило BEST ELO: максимальный рейтинг никогда не уменьшается.',
  },
  {
    q: 'Что делать при споре по результату?',
    a: 'Капитан вводит результат со скриншотом Scoreboard, соперник подтверждает. Если счета расходятся — матч переходит в DISPUTED и решается администратором. На скриншоты есть лимиты: 10 МБ для результата, 5 МБ для спора.',
  },
  {
    q: 'Как попасть в LOW KARMA очередь?',
    a: 'Учитываются последние 50 оценок за 90 дней. Если карма ≤ 3.0 и её поставили ≥ 5 уникальных игроков — вы попадаете в отдельную очередь LOW KARMA.',
  },
  {
    q: 'Как пригласить друзей в пати?',
    a: 'Пати собирается из списка друзей, которые сейчас онлайн. Допустимые размеры: 1/2/3/5 человек (4 запрещено). В режиме 1v1 пати недоступно.',
  },
  {
    q: 'Как работает поиск матча?',
    a: 'Нажмите «Начать поиск» — вы попадёте в общую очередь (5v5 — 10 игроков, 1v1 — 2). Диапазон ELO растёт с ожиданием (100 → 500). Найденный матч нужно принять за 30 секунд, иначе — cooldown.',
  },
  {
    q: 'Как проходит выбор карт (veto)?',
    a: 'После принятия матча капитаны по очереди банят карты (15 секунд на ход). Тайм-аут = случайный бан. Затем HOST публикует код комнаты CLUTCH-XXXX за 5 минут.',
  },
];
