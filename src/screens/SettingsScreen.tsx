// Раздел «Настройки» — реальные настройки пользователя (сохраняются на сервер).
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { UserSettings } from '../types';
import { Card, ScreenHeader } from '../components/ui';

const DEFAULT_SETTINGS: UserSettings = {
  notifyMatches: true,
  notifyMessages: true,
  notifyNews: true,
  language: 'ru',
  theme: 'dark',
};

export default function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const result = await api.settings();
        setSettings(result.settings);
        // Применяем тему: ручной выбор (localStorage) или схема Telegram WebView.
        let theme = localStorage.getItem('clutch.theme');
        if (theme !== 'dark' && theme !== 'light') {
          theme = window.Telegram?.WebApp?.colorScheme === 'light' ? 'light' : 'dark';
        }
        document.documentElement.dataset.theme = theme;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить настройки');
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  function applyTheme(theme: UserSettings['theme']) {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('clutch.theme', theme);
    } catch {
      /* ignore */
    }
  }

  async function update(patch: Partial<UserSettings>) {
    setError(null);
    setSaved(false);
    try {
      if (patch.theme) applyTheme(patch.theme);
      const result = await api.updateSettings(patch);
      setSettings(result.settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить настройки');
    }
  }

  function Toggle({
    label,
    hint,
    value,
    onChange,
  }: {
    label: string;
    hint?: string;
    value: boolean;
    onChange: () => void;
  }) {
    return (
      <div className="list-row" style={{ cursor: 'pointer' }} onClick={onChange}>
        <span>
          {label}
          {hint && <div className="muted tiny">{hint}</div>}
        </span>
        <span className={`switch ${value ? 'on' : ''}`} aria-hidden="true">
          <span className="knob" />
        </span>
      </div>
    );
  }

  return (
    <div className="screen">
      <ScreenHeader title="Настройки" onBack={onBack} />

      {error && <p className="error small">{error}</p>}
      {saved && <p className="win-text small">✓ Сохранено</p>}
      {!loaded && <p className="muted center">Загрузка...</p>}

      {loaded && (
        <>
          <Card head="Уведомления">
            <Toggle
              label="Матчи и приглашения"
              value={settings.notifyMatches}
              onChange={() => void update({ notifyMatches: !settings.notifyMatches })}
            />
            <Toggle
              label="Личные сообщения"
              value={settings.notifyMessages}
              onChange={() => void update({ notifyMessages: !settings.notifyMessages })}
            />
            <Toggle
              label="Новости и турниры"
              value={settings.notifyNews}
              onChange={() => void update({ notifyNews: !settings.notifyNews })}
            />
            <p className="muted tiny" style={{ marginTop: 8 }}>
              Отключение «Матчей» убирает сообщения бота о найденных матчах, veto, комнатах и результатах.
            </p>
          </Card>

          <Card head="Язык">
            <div className="seg">
              {(['ru', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  className={settings.language === lang ? 'active' : ''}
                  onClick={() => void update({ language: lang })}
                >
                  {lang === 'ru' ? 'Русский' : 'English'}
                </button>
              ))}
            </div>
          </Card>

          <Card head="Тема оформления">
            <div className="seg">
              {(['dark', 'light'] as const).map((theme) => (
                <button
                  key={theme}
                  className={settings.theme === theme ? 'active' : ''}
                  onClick={() => void update({ theme })}
                >
                  {theme === 'dark' ? 'Тёмная' : 'Светлая'}
                </button>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}