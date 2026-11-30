// Кастомизация профиля: аватар, баннер (в т.ч. анимированные GIF), описание (ТЗ п. 5.1).
import { useState } from 'react';
import { api } from '../api';
import type { MeView, MyUploadView } from '../types';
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
  const [nickname, setNickname] = useState(me.nickname);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(me.avatarUrl);
  const [bannerPreview, setBannerPreview] = useState<string | null>(me.bannerUrl);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [myBanners, setMyBanners] = useState<MyUploadView[]>([]);
  const [bannerPickerOpen, setBannerPickerOpen] = useState(false);

  async function openBannerPicker() {
    setError(null);
    try {
      setMyBanners((await api.myUploads('BANNER')).uploads);
      setBannerPickerOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить список фото');
    }
  }

  const NICKNAME_LIMIT = 3;
  const nicknameChangesLeft = Math.max(0, NICKNAME_LIMIT - me.nicknameChanges);
  const nicknameChanged = nickname.trim() !== me.nickname;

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
      const patch: { bio: string | null; avatarUploadId: string | null; bannerUploadId: string | null; nickname?: string } = {
        bio: bio.trim() || null,
        avatarUploadId,
        bannerUploadId,
      };
      if (nicknameChanged) patch.nickname = nickname.trim();
      await api.updateProfile(patch);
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
          <button className="btn btn-small" onClick={() => void openBannerPicker()}>
            Из загруженных
          </button>
          {bannerUploadId && (
            <button className="btn btn-small btn-danger" onClick={() => { setBannerUploadId(null); setBannerPreview(null); }}>
              Удалить
            </button>
          )}
        </div>
        {bannerPickerOpen && (
          <div className="upload-picker">
            <div className="row-between">
              <span className="muted small">Ваши загруженные изображения</span>
              <button className="btn btn-small" onClick={() => setBannerPickerOpen(false)}>
                Закрыть
              </button>
            </div>
            {myBanners.length === 0 ? (
              <p className="muted tiny">Пока нет ранее загруженных изображений.</p>
            ) : (
              <div className="upload-grid">
                {myBanners.map((upload) => (
                  <button
                    key={upload.id}
                    className={`upload-thumb${bannerUploadId === upload.id ? ' selected' : ''}`}
                    onClick={() => {
                      setBannerUploadId(upload.id);
                      setBannerPreview(upload.url);
                      setBannerPickerOpen(false);
                    }}
                    title="Использовать как баннер"
                  >
                    <img src={upload.url} alt="загруженное" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Card>

      <Card head="Никнейм">
        <label className="field">
          <span>Имя игрока (2–24 символа)</span>
          <input
            value={nickname}
            maxLength={24}
            disabled={nicknameChangesLeft === 0}
            onChange={(e) => setNickname(e.target.value)}
          />
          <span className="muted tiny">
            Осталось изменений: {nicknameChangesLeft}{' '}
            {nicknameChangesLeft === 0 ? '— лимит исчерпан' : `из ${NICKNAME_LIMIT}`}
          </span>
        </label>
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