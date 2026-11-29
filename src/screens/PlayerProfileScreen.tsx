// Профиль другого игрока (просмотр из друзей/поиска/составов).
import { useEffect, useState } from 'react';
import { api } from '../api';
import { formatDate } from '../data';
import type { PlayerProfileView } from '../types';
import LevelRing from '../components/LevelRing';

const KARMA_COLOR: Record<string, string> = {
  EXCELLENT: '#22C55E',
  GOOD: '#22C55E',
  NEUTRAL: '#EAB308',
  LOW: '#EF4444',
  NEW: '#9CA3AF',
};

export default function PlayerProfileScreen({
  playerId,
  onClose,
  onMessage,
  onRefreshSocial,
}: {
  playerId: string;
  onClose: () => void;
  onMessage: (friendId: string) => void;
  onRefreshSocial: () => void;
}) {
  const [profile, setProfile] = useState<PlayerProfileView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setProfile(null);
    setError(null);
    setNotice(null);
    void (async () => {
      try {
        const { player } = await api.player(playerId);
        setProfile(player);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить профиль');
      }
    })();
  }, [playerId]);

  async function sendFriend() {
    if (!profile) return;
    setError(null);
    setNotice(null);
    try {
      await api.sendFriendRequest(profile.id);
      setNotice('Заявка в друзья отправлена');
      setProfile((p) => (p ? { ...p, relationship: 'OUTGOING' as const } : p));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить заявку');
    }
  }

  async function acceptFriend() {
    if (!profile) return;
    setError(null);
    setNotice(null);
    try {
      // Отправка встречной заявки авто-принимает входящую (reciprocal).
      await api.sendFriendRequest(profile.id);
      setNotice('Вы теперь друзья');
      setProfile((p) => (p ? { ...p, relationship: 'FRIEND' as const } : p));
      onRefreshSocial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось принять заявку');
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal match-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div className="step-title">Профиль игрока</div>
          <button className="btn btn-small" onClick={onClose}>
            Закрыть
          </button>
        </div>

        {error && <p className="error small">{error}</p>}
        {notice && <p className="accent small">{notice}</p>}
        {!profile && !error && <p className="muted center">Загрузка...</p>}

        {profile && (
          <>
            <div className="player-view-head">
              <div className={`player-view-banner${profile.bannerUrl ? '' : ' placeholder'}`} style={profile.bannerUrl ? { backgroundImage: `url(${profile.bannerUrl})` } : undefined} />
              <div className="player-view-top">
                <div className="avatar lg">
                  {profile.avatarUrl ? <img src={profile.avatarUrl} alt="аватар" /> : profile.nickname.slice(0, 1).toUpperCase()}
                </div>
                <div className="player-view-meta">
                  <div className="nick">{profile.nickname}</div>
                  <div className="muted tiny">
                    CLUTCH.GG ID: {profile.id.toUpperCase()}
                    {profile.online ? ' · в сети' : ''}
                  </div>
                  {profile.bio && <div className="muted small">{profile.bio}</div>}
                </div>
                <LevelRing elo={profile.elo} size={76} />
              </div>
            </div>

            <div className="row-gap">
              {profile.relationship === 'FRIEND' && (
                <button className="btn btn-primary btn-block" onClick={() => onMessage(profile.id)}>
                  НАПИСАТЬ
                </button>
              )}
              {profile.relationship === 'NONE' && (
                <button className="btn btn-primary btn-block" onClick={() => void sendFriend()}>
                  ДОБАВИТЬ В ДРУЗЬЯ
                </button>
              )}
              {profile.relationship === 'OUTGOING' && (
                <span className="chip" style={{ margin: 'auto' }}>
                  заявка отправлена
                </span>
              )}
              {profile.relationship === 'INCOMING' && (
                <button className="btn btn-primary btn-block" onClick={() => void acceptFriend()}>
                  ПРИНЯТЬ ЗАЯВКУ
                </button>
              )}
            </div>

            <div className="player-view-stats">
              <div className="stat-grid">
                <Stat label="ELO" value={profile.elo} />
                <Stat label="BEST ELO" value={profile.bestElo} />
                <Stat label="Друзья" value={profile.friends} />
              </div>
              <div className="stat-grid">
                <Stat label="Матчи 5v5" value={profile.stats['5v5'].played} />
                <Stat label="W/L 5v5" value={`${profile.stats['5v5'].wins}/${profile.stats['5v5'].losses}`} />
                <Stat label="W/L 1v1" value={`${profile.stats['1v1'].wins}/${profile.stats['1v1'].losses}`} />
              </div>
            </div>

            {profile.history.length > 0 && (
              <div>
                <div className="muted small" style={{ marginBottom: 4 }}>
                  Последние матчи
                </div>
                {profile.history.slice(0, 5).map((m) => (
                  <div key={m.matchId} className={`card match-row ${m.won ? 'win' : 'loss'}`} style={{ padding: 8 }}>
                    <div className="small muted">{m.mode} · {formatDate(m.playedAt)}</div>
                    <div className="right small">
                      {m.won ? 'Победа' : 'Поражение'} · {m.ourScore}:{m.theirScore}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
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

export { KARMA_COLOR };