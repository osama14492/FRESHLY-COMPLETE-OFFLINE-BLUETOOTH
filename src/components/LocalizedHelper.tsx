import React from 'react';
import { Anchor, Coffee, Compass, Droplets, LifeBuoy, Shell, Ship, Sun, Waves } from 'lucide-react';
import { ExclusiveDeal, Language, MenuCategory, MenuItem } from '../types/cafe';

export function resolveAssetUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('//')
  ) {
    return trimmed;
  }
  const base = import.meta.env.BASE_URL || '/';
  if (trimmed.startsWith('/')) {
    if (base !== '/' && trimmed.startsWith(base)) {
      return trimmed;
    }
    return `${base}${trimmed.slice(1)}`;
  }
  return trimmed;
}

export function getCategoryName(cat: MenuCategory, lang: Language): string {
  switch (lang) {
    case 'ar':
      return cat.nameAr;
    case 'fr':
      return cat.nameFr;
    case 'de':
      return cat.nameDe;
    case 'ru':
      return cat.nameRu;
    default:
      return cat.nameEn;
  }
}

export function getItemName(item: MenuItem, lang: Language): string {
  switch (lang) {
    case 'ar':
      return item.nameAr;
    case 'fr':
      return item.nameFr;
    case 'de':
      return item.nameDe;
    case 'ru':
      return item.nameRu;
    default:
      return item.nameEn;
  }
}

export function getItemDesc(item: MenuItem, lang: Language): string {
  switch (lang) {
    case 'ar':
      return item.descAr;
    case 'fr':
      return item.descFr;
    case 'de':
      return item.descDe;
    case 'ru':
      return item.descRu;
    default:
      return item.descEn;
  }
}

export function getDealTitle(deal: ExclusiveDeal, lang: Language): string {
  switch (lang) {
    case 'ar':
      return deal.titleAr;
    case 'fr':
      return deal.titleFr;
    case 'de':
      return deal.titleDe;
    case 'ru':
      return deal.titleRu;
    default:
      return deal.titleEn;
  }
}

export const MaritimeIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'w-4 h-4',
}) => {
  switch (name) {
    case 'Waves':
      return <Waves className={className} />;
    case 'Droplets':
      return <Droplets className={className} />;
    case 'Compass':
      return <Compass className={className} />;
    case 'Anchor':
      return <Anchor className={className} />;
    case 'Ship':
      return <Ship className={className} />;
    case 'Shell':
      return <Shell className={className} />;
    case 'LifeBuoy':
      return <LifeBuoy className={className} />;
    case 'Sun':
      return <Sun className={className} />;
    default:
      return <Coffee className={className} />;
  }
};
