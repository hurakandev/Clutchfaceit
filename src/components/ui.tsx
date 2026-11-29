import type { ReactNode } from 'react';

/** Верхняя панель экрана: назад (опционально), заголовок, действие справа. */
export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack?: () => void;
  right?: ReactNode;
}) {
  return (
    <div className="screen-header">
      {onBack && (
        <button className="btn btn-small" onClick={onBack}>
          ← Назад
        </button>
      )}
      <h1 className="screen-title" style={{ flex: 1 }}>
        {title}
      </h1>
      {right}
    </div>
  );
}

/** Панель-карточка с необязательным заголовком и действием. */
export function Card({
  head,
  action,
  children,
  className,
}: {
  head?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={className ? `card ${className}` : 'card'}>
      {(head || action) && (
        <div className="card-head">
          <span>{head}</span>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Строка списка: слева подпись, справа значение; кликабельна при onClick. */
export function ListRow({
  left,
  right,
  onClick,
}: {
  left: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className={onClick ? 'list-row link-row' : 'list-row'} onClick={onClick} role={onClick ? 'button' : undefined}>
      <span>{left}</span>
      {right && <span className="muted">{right}</span>}
    </div>
  );
}

/** Пустое состояние: иконка, заголовок, подсказка, действие. */
export function EmptyState({
  icon = '·',
  title,
  hint,
  action,
}: {
  icon?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <div className="empty-title">{title}</div>
      {hint && <div className="muted small">{hint}</div>}
      {action && <div style={{ marginTop: 10 }}>{action}</div>}
    </div>
  );
}

/** Чип-метка. */
export function Chip({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className="chip" style={color ? { color } : undefined}>
      {children}
    </span>
  );
}

/** Скелет-плашка «раздел в разработке». */
export function ComingSoon({ children }: { children?: ReactNode }) {
  return (
    <div className="coming-soon">
      <span className="chip">в разработке</span>
      {children && <span className="muted small">{children}</span>}
    </div>
  );
}