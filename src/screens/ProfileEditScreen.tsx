// Кастомизация профиля: аватар, баннер (в т.ч. анимированные GIF), описание (ТЗ п. 5.1).
import { useState } from 'react';
import { api } from '../api';
import type { MeView } from '../types';
import { Card, ScreenHeader } from '../components/ui';

export default function ProfileEditScreen({
  me,
  onBack,
  onRefresh,
}: {
  me: MeView;
  onBack: () => void;
  onRefresh: () => void;
}) {
  const [avatarUploadId, setAvatarUploadId] = useState<string | null>(me.avatarUrl ? me.avatarUrl.split('/').pop() ?? null : null);
  const [bannerUploadId, setBannerUploadId] = useState<string | null>(me.bannerUrl ? me.bannerUrl.split('/').pop() ?? null : null);
  const [bio, setBio] = useState(me.bio ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(me.avatarUrl);
  const [bannerPreview, setBannerPreview] = useState<string | null>(me.bannerUrl);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function pickFile(kind: 'AVATAR' | 'BANNER', file: File | null) {
    if (!file) return;
    setError(null);
    try {
      const result = await api.upload(file, kind);
      const url = result.upload.url;
      const preview = `${url.split('?')[0]}?token=${url.split('token=')[1]}`;
      if (kind === 'AVATAR') {
        setAvatarUploadId(result.upload.id);
        setAvatarPreview(preview);
      } else {
        setBannerUploadId(result.upload.id);
        setBannerPreview(preview);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить файл');
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await api.updateProfile({ bio: bio.trim() || null, avatarUploadId, bannerUploadId });
      onRefresh();
      onBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="screen">
      <ScreenHeader title="Кастомизация" onBack={onBack} />

      {error && <p className="error small">{error}</p>}

      <Card>
        <div className="profile-edit-preview">
          <div className="profile-edit-banner">
            {bannerPreview ? (
              <img src={bannerPreview} alt="баннер" />
            ) : (
              <span className="muted small">Баннер не задан</span>
            )}
          </div>
          <div className="profile-edit-avatar">
            {avatarPreview ? (
              <img src={avatarPreview} alt="аватар" />
            ) : (
              <span className="avatar lg">{me.nickname.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
        </div>
      </Card>

      <Card head="Аватар">
        <p className="muted tiny">PNG, JPG, WebP, GIF (в т.ч. анимированный) до 10 МБ.</p>
        <div className="row-gap">
          <label className="btn btn-small">
            Загрузить
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void pickFile('AVATAR', e.target.files?.[0] ?? null)}
            />
          </label>
          {avatarUploadId && (
            <button className="btn btn-small btn-danger" onClick={() => { setAvatarUploadId(null); setAvatarPreview(null); }}>
              Удалить
            </button>
          )}
        </div>
      </Card>

      <Card head="Баннер">
        <p className="muted tiny">PNG, JPG, WebP, GIF (в т.ч. анимированный) до 10 МБ.</p>
        <div className="row-gap">
          <label className="btn btn-small">
            Загрузить
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => void pickFile('BANNER', e.target.files?.[0] ?? null)}
            />
          </label>
          {bannerUploadId && (
            <button className="btn btn-small btn-danger" onClick={() => { setBannerUploadId(null); setBannerPreview(null); }}>
              Удалить
            </button>
          )}
        </div>
      </Card>

      <Card head="Описание">
        <label className="field">
          <span>О себе (до 150 символов)</span>
          <textarea value={bio} maxLength={150} onChange={(e) => setBio(e.target.value)} rows={3} placeholder="Расскажите о себе" />
          <span className="muted tiny">{bio.length}/150</span>
        </label>
      </Card>

      <button className="btn btn-primary btn-block" disabled={saving} onClick={() => void save()}>
        {saving ? 'СОХРАНЕНИЕ...' : 'СОХРАНИТЬ'}
      </button>
    </div>
  );
}