import { CafeSettings, Currency, MenuItem } from '../types/cafe';

export const CURRENCY_SYMBOLS: Record<Currency, string> = {
  EGP: 'ج.م',
  EUR: '€',
  USD: '$',
};

export const CURRENCY_LABELS: Record<Currency, string> = {
  EGP: 'EGP',
  EUR: 'EUR',
  USD: 'USD',
};

export function getItemPriceInCurrency(
  item: MenuItem,
  currency: Currency,
  settings: CafeSettings
): number {
  if (currency === 'USD') return Number(item.priceUsd.toFixed(2));
  if (currency === 'EUR') {
    return item.priceEur > 0
      ? Number(item.priceEur.toFixed(2))
      : Number((item.priceUsd * settings.rateEurPerUsd).toFixed(2));
  }
  return item.priceEgp > 0
    ? Math.round(item.priceEgp)
    : Math.round(item.priceUsd * settings.rateEgpPerUsd);
}

export function convertAmount(
  amount: number,
  from: Currency,
  to: Currency,
  settings: CafeSettings
): number {
  if (from === to) return amount;
  let usd = amount;
  if (from === 'EGP') usd = amount / (settings.rateEgpPerUsd || 50);
  if (from === 'EUR') usd = amount / (settings.rateEurPerUsd || 0.92);

  if (to === 'USD') return Number(usd.toFixed(2));
  if (to === 'EUR') return Number((usd * (settings.rateEurPerUsd || 0.92)).toFixed(2));
  return Math.round(usd * (settings.rateEgpPerUsd || 50));
}

export function formatMoney(amount: number, currency: Currency, lang: string = 'en'): string {
  const formatted =
    currency === 'EGP'
      ? Math.round(amount).toLocaleString(lang === 'ar' ? 'ar-EG' : 'en-US')
      : amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  if (currency === 'EGP') {
    return lang === 'ar' ? `${formatted} ج.م` : `EGP ${formatted}`;
  }
  if (currency === 'EUR') {
    return `€${formatted}`;
  }
  return `$${formatted}`;
}

export function getAllCurrencyEquivalents(
  amount: number,
  baseCurrency: Currency,
  settings: CafeSettings
): Record<Currency, number> {
  return {
    EGP: convertAmount(amount, baseCurrency, 'EGP', settings),
    EUR: convertAmount(amount, baseCurrency, 'EUR', settings),
    USD: convertAmount(amount, baseCurrency, 'USD', settings),
  };
}
