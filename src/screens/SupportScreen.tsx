// Раздел «Поддержка»: реальная связь (бот/ссылка поддержки) + база знаний (FAQ).
import { useState } from 'react';
import { FAQ } from '../data';
import type { AppConfigView } from '../types';
import { Card, ScreenHeader } from '../components/ui';

export default function SupportScreen({
  onBack,
  config,
}: {
  onBack: () => void;
  config: AppConfigView | null;
}) {
  const [open, setOpen] = useState<number | null>(null);

  const contactUrl = config?.supportUrl ?? (config?.botUsername ? `https://t.me/${config.botUsername}` : null);

  return (
    <div className="screen">
      <ScreenHeader title="Поддержка" onBack={onBack} />

      <Card head="Связь с нами">
        {contactUrl ? (
          <a className="btn btn-block btn-primary" href={contactUrl} target="_blank" rel="noreferrer">
            НАПИСАТЬ В ПОДДЕРЖКУ
          </a>
        ) : (
          <p className="muted small">Ссылка на поддержку не настроена — напишите боту напрямую.</p>
        )}
        <p className="muted tiny" style={{ marginTop: 8 }}>
          Сообщения о спорах и санкциях удобнее отправлять через бота — они попадают к модераторам.
        </p>
      </Card>

      <Card head="Частые вопросы">
        {FAQ.map((item, index) => (
          <div key={item.q}>
            <div
              className="list-row link-row"
              role="button"
              onClick={() => setOpen(open === index ? null : index)}
            >
              <span>{item.q}</span>
              <span className="muted">{open === index ? '▲' : '▼'}</span>
            </div>
            {open === index && <p className="muted small" style={{ padding: '0 12px 10px' }}>{item.a}</p>}
          </div>
        ))}
      </Card>

      <Card head="Правила платформы">
        <p className="muted small">
          Полные правила матчмейкинга, кармы и санкций описаны в документации проекта.
        </p>
      </Card>
    </div>
  );
}