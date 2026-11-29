// Раздел «Инвентарь» — реальные предметы игрока (награды за турниры).
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { InventoryView } from '../types';
import { Card, Chip, EmptyState, ScreenHeader } from '../components/ui';

const KIND_LABEL: Record<string, string> = {
  BADGE: 'Значок',
  SKIN: 'Скин',
  CRATE: 'Кейс',
  TITLE: 'Титул',
};

const SOURCE_LABEL: Record<string, string> = {
  TOURNAMENT: 'Турнир',
  PREMIUM: 'Премиум',
  REWARD: 'Награда',
};

export default function InventoryScreen({ onBack }: { onBack: () => void }) {
  const [inventory, setInventory] = useState<InventoryView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        setInventory(await api.inventory());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Не удалось загрузить инвентарь');
      }
    })();
  }, []);

  if (!inventory && !error) return <p className="muted center">Загрузка...</p>;
  if (error) return <p className="error center">{error}</p>;
  if (!inventory) return null;

  const ownedIds = new Set(inventory.items.map((i) => i.itemId));

  return (
    <div className="screen">
      <ScreenHeader
        title="Инвентарь"
        onBack={onBack}
        right={<Chip color="#22C55E">{inventory.items.length} предметов</Chip>}
      />

      <Card head="Мои предметы">
        {inventory.items.length === 0 ? (
          <EmptyState
            icon="🎮"
            title="Коллекция пуста"
            hint="Предметы выдаются за призовые места в турнирах"
          />
        ) : (
          <div className="item-grid">
            {inventory.items.map((item) => (
              <div key={item.id} className="item-card" style={{ borderColor: item.color }}>
                <div className="item-kind">{KIND_LABEL[item.kind] ?? item.kind}</div>
                <div className="item-name" style={{ color: item.color }}>
                  {item.name}
                </div>
                <div className="muted tiny">
                  {item.rarity} · {SOURCE_LABEL[item.source] ?? item.source}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card head="Доступные предметы">
        {inventory.catalog.map((def) => {
          const owned = ownedIds.has(def.id);
          return (
            <div key={def.id} className="list-row">
              <span>
                <strong style={{ color: def.color }}>{def.name}</strong>
                <div className="muted tiny">{def.description}</div>
              </span>
              <span className="muted small">
                {owned ? '✓ в коллекции' : `${KIND_LABEL[def.kind] ?? def.kind} · ${SOURCE_LABEL[def.source] ?? def.source}`}
              </span>
            </div>
          );
        })}
        <p className="muted tiny" style={{ marginTop: 8 }}>
          Предметы за турниры выдаются автоматически топ-3 участникам (prizeType REWARD_ITEM).
        </p>
      </Card>
    </div>
  );
}