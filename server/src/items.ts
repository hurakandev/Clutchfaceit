// Каталог предметов платформы CLUTCH.GG (инвентарь игрока).
export type ItemKind = 'BADGE' | 'SKIN' | 'CRATE' | 'TITLE';
export type ItemRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';
export type ItemSource = 'TOURNAMENT' | 'PREMIUM' | 'REWARD';

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: ItemRarity;
  description: string;
  source: ItemSource;
}

export const ITEM_CATALOG: ItemDef[] = [
  {
    id: 'badge_weekly',
    name: 'Значок Weekly Cup',
    kind: 'BADGE',
    rarity: 'COMMON',
    description: 'Участие в Clutch Weekly Cup.',
    source: 'TOURNAMENT',
  },
  {
    id: 'title_duelist',
    name: 'Титул «Дуэлянт»',
    kind: 'TITLE',
    rarity: 'RARE',
    description: 'Победитель турнира Duel Masters.',
    source: 'TOURNAMENT',
  },
  {
    id: 'badge_winter',
    name: 'Значок Winter Open',
    kind: 'BADGE',
    rarity: 'COMMON',
    description: 'Участие в Winter Open.',
    source: 'TOURNAMENT',
  },
  {
    id: 'crate_night',
    name: 'Кейс Night Duel',
    kind: 'CRATE',
    rarity: 'EPIC',
    description: 'Трофей турнира Night Duel Sprint.',
    source: 'TOURNAMENT',
  },
  {
    id: 'badge_autumn',
    name: 'Значок Autumn Major',
    kind: 'BADGE',
    rarity: 'RARE',
    description: 'Участие в Autumn Major.',
    source: 'TOURNAMENT',
  },
  {
    id: 'skin_fire',
    name: 'Скин Firestorm',
    kind: 'SKIN',
    rarity: 'LEGENDARY',
    description: 'Эксклюзивная награда премиум-лиги.',
    source: 'PREMIUM',
  },
];

export function itemById(id: string): ItemDef | null {
  return ITEM_CATALOG.find((item) => item.id === id) ?? null;
}

export function itemByPrizeText(text: string): ItemDef | null {
  const clean = text.trim();
  return itemById(clean) ?? ITEM_CATALOG.find((item) => item.name.toLowerCase() === clean.toLowerCase()) ?? null;
}

export function rarityColor(rarity: ItemRarity): string {
  switch (rarity) {
    case 'COMMON':
      return '#9ca3af';
    case 'RARE':
      return '#3b82f6';
    case 'EPIC':
      return '#a855f7';
    case 'LEGENDARY':
      return '#f97316';
  }
}
