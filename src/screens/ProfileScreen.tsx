import { useState } from 'react';
import { getLevel } from '../data';
import type { AppConfigView, HistoryItem, MeView } from '../types';
import { Card, Chip, ListRow } from '../components/ui';
import InventoryScreen from './InventoryScreen';
import SettingsScreen from './SettingsScreen';
import SupportScreen from './SupportScreen';

const KARMA_COLOR: Record<string, string> = {
  EXCELLENT: '#22C55E',
  GOOD: '#22C55E',
  NEUTRAL: '#EAB308',
  LOW: '#EF4444',
  NEW: '#9CA3AF',
};

type ProfileView = 'main' | 'inventory' | 'settings' | 'support';

export default function ProfileScreen({
  me,
  history,
  onOpenFriends,
  onOpenMessages,
  config,
}: {
  me: MeView;
  history: HistoryItem[];
  onOpenFriends: () => void;
  onOpenMessages: () => void;
  config: AppConfigView | null;
}) {
  const [view, setView] = useState<ProfileView>('main');
  const [notice, setNotice] = useState<string | null>(null);
  const modes = ['5v5', '1v1'] as const;

  if (view === 'inventory') return <InventoryScreen onBack={() => setView('main')} />;
  if (view === 'settings') return <SettingsScreen onBack={() => setView('main')} />;
  if (view === 'support') return <SupportScreen onBack={() => setView('main')} config={config} />;

  function stats(mode: (typeof modes)[number]) {
    const list = history.filter((m) => m.mode === mode);
    const wins = list.filter((m) => m.won).length;
    const elo = mode === '5v5' ? me.elo5 : me.elo1;
    const best = Math.max(mode === '5v5' ? me.bestElo5 : me.bestElo1, ...list.map((m) => m.eloAfter), elo);
    return {
      played: me.stats[mode].played || list.length,
      wins: me.stats[mode].wins || wins,
      losses: me.stats[mode].losses || list.length - wins,
      best,
      elo,
    };
  }

  return (
    <div className="screen">
      <h1 className="screen-title">Профиль</h1>

      <Card className="profile-head">
        <div className="banner" />
        <div className="avatar lg">{me.nickname.slice(0, 1).toUpperCase()}</div>
        <div className="nick">{me.nickname}</div>
        <div className="muted small">
          CLUTCH.GG ID: {me.id.toUpperCase()}
          {me.cfProfileId ? ` · ${me.cfProfileId}` : ''}
        </div>
        <div className="badges">
          <Chip color={KARMA_COLOR[me.karma.category]}>
            KARMA · {me.karma.category} {me.karma.value ? me.karma.value.toFixed(1) : ''}
          </Chip>
          <Chip>Друзья · {me.friends}/50</Chip>
          {me.telegramId && <Chip>TG {me.telegramId}</Chip>}
          {me.status !== 'ACTIVE' && <Chip color={KARMA_COLOR.LOW}>{me.status}</Chip>}
        </div>
      </Card>

      <Card head="Карма">
        <div className="karma-row">
          <div className="karma-value" style={{ color: KARMA_COLOR[me.karma.category] }}>
            {me.karma.value ? me.karma.value.toFixed(1) : '—'}
          </div>
          <div>
            <div className="small">{me.karma.category}</div>
            <div className="muted tiny">
              учтено оценок: {me.karma.count} · уникальных: {me.karma.uniqueRaters}
            </div>
            <div className="muted tiny">Учитываются последние 50 оценок за 90 дней.</div>
          </div>
        </div>
      </Card>

      <Card>
        <ListRow left="Друзья" right="›" onClick={onOpenFriends} />
        <ListRow left="Личные сообщения" right="›" onClick={onOpenMessages} />
        <ListRow left="Инвентарь" right="›" onClick={() => setView('inventory')} />
        <ListRow
          left="Премиум"
          right={<Chip color="#f97316">CLUTCH+</Chip>}
          onClick={() => setNotice('Премиум — раздел в разработке')}
        />
        <ListRow left="Настройки" right="›" onClick={() => setView('settings')} />
        <ListRow left="Поддержка" right="›" onClick={() => setView('support')} />
      </Card>
      {notice && <p className="muted tiny">{notice}</p>}

      {modes.map((mode) => {
        const s = stats(mode);
        const winRate = s.played ? Math.round((s.wins / s.played) * 100) : 0;
        return (
          <Card
            key={mode}
            head={`Ranked ${mode}`}
            action={
              <Chip color={getLevel(s.elo).color}>LEVEL {getLevel(s.elo).label}</Chip>
            }
          >
            <div className="stat-grid">
              <Stat label="ELO" value={s.elo} />
              <Stat label="BEST ELO" value={s.best} />
              <Stat label="Матчи" value={s.played} />
              <Stat label="Победы" value={s.wins} />
              <Stat label="Поражения" value={s.losses} />
              <Stat label="Win rate" value={`${winRate}%`} />
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat">
      <span className="muted tiny">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}