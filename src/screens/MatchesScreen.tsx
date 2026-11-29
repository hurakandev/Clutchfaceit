import { useState } from 'react';
import { formatDate, type Mode } from '../data';
import type { HistoryItem } from '../types';
import { Card, EmptyState, Chip } from '../components/ui';

export default function MatchesScreen({
  history,
  loading,
  hasActiveMatch,
}: {
  history: HistoryItem[];
  loading: boolean;
  hasActiveMatch: boolean;
}) {
  const [filter, setFilter] = useState<'all' | Mode>('all');
  const list = history.filter((m) => filter === 'all' || m.mode === filter);
  const wins = list.filter((m) => m.won).length;
  const losses = list.length - wins;

  return (
    <div className="screen">
      <div className="screen-header">
        <h1 className="screen-title" style={{ flex: 1 }}>
          Матчи
        </h1>
        <Chip>{history.length} завершено</Chip>
      </div>

      <div className="seg">
        {(['all', '5v5', '1v1'] as const).map((f) => (
          <button key={f} className={filter === f ? 'active' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'Все' : f}
          </button>
        ))}
      </div>

      {!loading && list.length > 0 && (
        <div className="stat-grid">
          <Stat label="Победы" value={wins} />
          <Stat label="Поражения" value={losses} />
          <Stat label="Win rate" value={list.length ? `${Math.round((wins / list.length) * 100)}%` : '—'} />
        </div>
      )}

      {hasActiveMatch && (
        <Card head="Текущий матч">
          <p className="muted small">Матч в процессе — следите за оверлеем на главной.</p>
        </Card>
      )}

      {loading && <p className="muted center">Загрузка...</p>}

      {!loading && list.length === 0 && (
        <Card>
          <EmptyState
            icon="⚔"
            title="Завершённых матчей пока нет"
            hint="Сыграйте первый матч — история и статистика появятся здесь"
          />
        </Card>
      )}

      {list.map((m) => (
        <div key={m.matchId} className={`card match-row ${m.won ? 'win' : 'loss'}`}>
          <div>
            <div className="small muted">
              {m.matchId} · {m.mode} · {formatDate(m.playedAt)}
            </div>
            <div>
              <strong>{m.won ? 'Победа' : 'Поражение'}</strong> · {m.map ?? '—'}
            </div>
          </div>
          <div className="right">
            <div className="score">
              {m.ourScore}:{m.theirScore}
            </div>
            <div className={m.delta > 0 ? 'win-text small' : 'loss-text small'}>
              {m.delta > 0 ? '+' : ''}
              {m.delta} ELO{m.floorProtection ? ' — FLOOR PROTECTION' : ''}
            </div>
          </div>
        </div>
      ))}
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