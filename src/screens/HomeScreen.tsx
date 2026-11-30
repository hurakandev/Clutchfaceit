import { useEffect, useState } from 'react';
import { api } from '../api';
import { countdownLabel, formatDate, type Mode } from '../data';
import { useNow } from '../hooks';
import type { MeView, QueueView, TournamentView } from '../types';
import { Card, EmptyState } from '../components/ui';
import LevelRing from '../components/LevelRing';

function prizeLabel(t: TournamentView): string {
  if (t.prizeType === 'NONE' || !t.prizeAmount) return 'Без приза';
  const unit = t.prizeType === 'STARS' ? '★' : t.prizeType === 'CASH' ? '₽' : '';
  return `${t.prizeAmount.toLocaleString('ru-RU')} ${unit}`.trim();
}

export interface PartyMember {
  id: string;
  nickname: string;
  elo: number;
  avatarUrl: string | null;
  bannerUrl: string | null;
  online: boolean;
}

interface Props {
  me: MeView;
  mode: Mode;
  onMode: (mode: Mode) => void;
  queue: QueueView | null;
  party: PartyMember[];
  candidates: PartyMember[];
  onToggleParty: (player: PartyMember) => void;
  onSearch: () => void;
  partyError: string | null;
  offset: number;
  devMode: boolean;
  busy: boolean;
  onOpenTournaments: () => void;
  onDemoSearch: (mode: Mode, bots: number) => void;
  onReset: () => void;
  onOpenBotConsole: () => void;
  onOpenFriends: () => void;
  hasActiveMatch: boolean;
}

export default function HomeScreen({
  me,
  mode,
  onMode,
  queue,
  party,
  candidates,
  onToggleParty,
  onSearch,
  partyError,
  offset,
  devMode,
  busy,
  onOpenTournaments,
  onDemoSearch,
  onReset,
  onOpenBotConsole,
  onOpenFriends,
  hasActiveMatch,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tournaments, setTournaments] = useState<TournamentView[]>([]);
  const now = useNow();
  const inQueue = !!queue;
  const cooldownLeft = me.cooldownUntil > now + offset ? Math.ceil((me.cooldownUntil - (now + offset)) / 60_000) : 0;
  const totalWins = me.stats['5v5'].wins + me.stats['1v1'].wins;
  const totalLosses = me.stats['5v5'].losses + me.stats['1v1'].losses;

  // Реальные турниры из API (никаких заглушек).
  useEffect(() => {
    void (async () => {
      try {
        const response = await api.tournaments();
        setTournaments(response.tournaments);
      } catch {
        /* нет связи — секция скрыта */
      }
    })();
  }, []);

  const featured = tournaments
    .filter((t) => t.status === 'REGISTRATION OPEN')
    .sort((a, b) => b.prizeAmount - a.prizeAmount || a.startsAt - b.startsAt)
    .slice(0, 2);

  return (
    <div className="screen">
      <h1 className="screen-title">Главная</h1>

      {hasActiveMatch && (
        <div className="live-card">
          <span className="live-dot" />
          <span>
            <strong>Матч активен</strong> — вернитесь к оверлею матча
          </span>
          <span className="live-card-hint">вверху экрана</span>
        </div>
      )}

      <Card className="player-card">
        <div className="player-top">
          <div className="avatar">
            {me.avatarUrl ? <img src={me.avatarUrl} alt="аватар" /> : me.nickname.slice(0, 1).toUpperCase()}
          </div>
          <div className="player-meta">
            <div className="nick">{me.nickname}</div>
            <div className="muted small">{me.elo} ELO · BEST {me.bestElo}</div>
            <div className="muted tiny">
              Всего {totalWins}W/{totalLosses}L · режим: {mode === '5v5' ? '5v5' : '1v1'}
            </div>
          </div>
          <LevelRing elo={me.elo} size={88} />
        </div>
      </Card>

      <Card head="Режим">
        <div className="seg">
          <button className={mode === '5v5' ? 'active' : ''} onClick={() => onMode('5v5')} disabled={inQueue || busy}>
            5v5 Ranked
          </button>
          <button className={mode === '1v1' ? 'active' : ''} onClick={() => onMode('1v1')} disabled={inQueue || busy}>
            1v1 Duel
          </button>
        </div>
        {mode === '1v1' && (
          <p className="muted small">Пати доступно только в режиме 5v5. В 1v1 подбирается один соперник.</p>
        )}
      </Card>

      {mode === '5v5' && (
        <Card head="Ваш состав" action={<span className="muted small">{party.length + 1}/5</span>}>
          <div className="party-row">
            <div className="party-slot filled">
              <div className={`party-banner${me.bannerUrl ? '' : ' placeholder'}`} style={me.bannerUrl ? { backgroundImage: `url(${me.bannerUrl})` } : undefined} />
              <div className="avatar sm party-avatar">
                {me.avatarUrl ? <img src={me.avatarUrl} alt="аватар" /> : me.nickname.slice(0, 1).toUpperCase()}
              </div>
              <span className="small">{me.nickname}</span>
              <span className="muted tiny">{me.elo}</span>
            </div>
            {party.map((p) => (
              <button key={p.id} className="party-slot filled" onClick={() => onToggleParty(p)} title="Убрать из пати">
                <div className={`party-banner${p.bannerUrl ? '' : ' placeholder'}`} style={p.bannerUrl ? { backgroundImage: `url(${p.bannerUrl})` } : undefined} />
                <div className="avatar sm party-avatar">
                  {p.avatarUrl ? <img src={p.avatarUrl} alt="аватар" /> : p.nickname.slice(0, 1).toUpperCase()}
                </div>
                <span className="small">{p.nickname}</span>
                <span className="muted tiny">{p.elo}</span>
              </button>
            ))}
            {party.length < 4 && (
              <button className="party-slot add" onClick={() => setPickerOpen((o) => !o)}>
                +
              </button>
            )}
          </div>
          {pickerOpen && (
            <div className="picker">
              <div className="muted small">Только друзья онлайн. В пати допустимо 1/2/3/5 человек.</div>
              {candidates.filter((c) => !party.some((p) => p.id === c.id) && c.online).length === 0 ? (
                <EmptyState
                  icon="👥"
                  title="Друзей онлайн нет"
                  hint="Пригласите игроков, чтобы собирать пати"
                  action={
                    <button className="btn btn-small" onClick={onOpenFriends}>
                      Найти игроков
                    </button>
                  }
                />
              ) : (
                candidates
                  .filter((c) => !party.some((p) => p.id === c.id) && c.online)
                  .map((c) => (
                    <div key={c.id} className="list-row">
                      <span>
                        <strong>{c.nickname}</strong> <span className="muted tiny">{c.elo} ELO</span>
                      </span>
                      <button
                        className="btn btn-small"
                        onClick={() => {
                          onToggleParty(c);
                          setPickerOpen(false);
                        }}
                      >
                        Пригласить
                      </button>
                    </div>
                  ))
              )}
            </div>
          )}
          {partyError && <p className="error small">{partyError}</p>}
        </Card>
      )}

      <button className="btn btn-primary btn-play" onClick={onSearch} disabled={inQueue || busy || cooldownLeft > 0}>
        {cooldownLeft > 0 ? `COOLDOWN ${cooldownLeft} МИН` : inQueue ? 'ПОИСК ИДЁТ...' : 'НАЧАТЬ ПОИСК'}
      </button>

      {featured.length > 0 && (
        <Card
          head="Топ-2 турнира"
          action={
            <button className="link" onClick={onOpenTournaments}>
              Все →
            </button>
          }
        >
          <div className="tour-list">
            {featured.map((t) => (
              <div key={t.id} className="card tour-card">
                <div className="tour-title">{t.title}</div>
                <div className="tour-foot">
                  <div className="tour-meta">
                    <span className="accent">{prizeLabel(t)}</span>
                    <span className="muted small">
                      {formatDate(t.startsAt)} · <span className="accent">{countdownLabel(t.startsAt, now)}</span>
                    </span>
                  </div>
                  <button className="btn btn-small" onClick={onOpenTournaments}>
                    СМОТРЕТЬ
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {devMode && (
        <Card head="Демо-режим">
          <p className="muted small">
            Поиск реальный: в очередь попадают только те, кто нажал «Поиск». Демо-кнопки добавляют ботов в очередь.
          </p>
          <div className="row-gap">
            <button className="btn btn-small" onClick={() => onDemoSearch('5v5', 9)} disabled={busy || inQueue}>
              5v5 + 9 ботов
            </button>
            <button className="btn btn-small" onClick={() => onDemoSearch('1v1', 1)} disabled={busy || inQueue}>
              1v1 + бот
            </button>
            <button className="btn btn-small" onClick={onOpenBotConsole}>
              Консоль бота
            </button>
            <button className="btn btn-small" onClick={onReset}>
              Сброс матчей
            </button>
          </div>
        </Card>
      )}
    </div>
  );
}