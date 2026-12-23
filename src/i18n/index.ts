import { addDaysISO, fromISODate, todayISO } from '@/lib/format';

import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { ja } from './ja';
import { pt, type Dict, type Key } from './pt';
import { ru } from './ru';
import { zh } from './zh';

export type { Key } from './pt';
export type Lang = 'pt' | 'en' | 'es' | 'fr' | 'it' | 'de' | 'zh' | 'ja' | 'ru';
export type Params = Record<string, string | number>;

export const LANGUAGES: { code: Lang; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
  { code: 'de', name: 'Deutsch' },
  { code: 'zh', name: '中文（简体）' },
  { code: 'ja', name: '日本語' },
  { code: 'ru', name: 'Русский' },
];

/** Usado quando nenhum idioma do dispositivo está traduzido. */
export const FALLBACK_LANG: Lang = 'en';

export const DICTS: Record<Lang, Dict> = { pt, en, es, fr, it, de, zh, ja, ru };
// en-GB: datas dia/mês/ano, como nos campos de data da app
export const LOCALES: Record<Lang, string> = {
  pt: 'pt-PT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', de: 'de-DE', zh: 'zh-CN', ja: 'ja-JP', ru: 'ru-RU',
};

export const isLang = (v: unknown): v is Lang => typeof v === 'string' && Object.prototype.hasOwnProperty.call(DICTS, v);

/** Escolhe o primeiro idioma do dispositivo (por ordem de preferência) que a app conhece. */
export function pickLanguage(deviceTags: (string | null | undefined)[]): Lang {
  for (const tag of deviceTags) {
    const code = tag?.toLowerCase().split(/[-_]/)[0];
    if (isLang(code)) return code;
  }
  return FALLBACK_LANG;
}

/** Forma do plural. Escrito à mão porque nem todos os telemóveis têm Intl.PluralRules. */
export function pluralIndex(lang: Lang, n: number): number {
  if (lang === 'zh' || lang === 'ja') return 0;
  if (lang === 'fr') return n < 2 ? 0 : 1;
  if (lang === 'ru') {
    const d = n % 10;
    const h = n % 100;
    if (d === 1 && h !== 11) return 0;
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 1;
    return 2;
  }
  return n === 1 ? 0 : 1;
}

/** As chaves cujo texto tem plurais usam o parâmetro {n}. */
export function translate(lang: Lang, key: Key, params?: Params): string {
  let s = DICTS[lang][key];
  if (s.includes('|')) s = s.split('|')[pluralIndex(lang, Number(params?.n ?? 0))];
  return params ? s.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m)) : s;
}

const CATEGORY_KEYS: Record<string, Key> = {
  'Alimentação': 'cat.food',
  Supermercado: 'cat.groceries',
  'Habitação': 'cat.housing',
  'Água e eletricidade': 'cat.utilities',
  Internet: 'cat.internet',
  Transportes: 'cat.transport',
  'Combustível': 'cat.fuel',
  Restaurantes: 'cat.restaurants',
  Lazer: 'cat.leisure',
  Viagens: 'cat.travel',
  'Saúde': 'cat.health',
  Prendas: 'cat.gifts',
  Outros: 'cat.other',
};

/** Textos, valores e datas num idioma. */
export function createI18n(lang: Lang) {
  const locale = LOCALES[lang];
  const t = (key: Key, params?: Params) => translate(lang, key, params);
  const eur = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });
  const decimals = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const date = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, o);
  const long = date({ day: 'numeric', month: 'long' });
  const longYear = date({ day: 'numeric', month: 'long', year: 'numeric' });
  const monthYear = date({ month: 'long', year: 'numeric' });
  const monthOnly = date({ month: 'short' });
  const stamp = date({ dateStyle: 'short', timeStyle: 'short' });
  const decimalComma = !['en', 'zh', 'ja'].includes(lang);

  const formatMoney = (cents: number, opts: { sign?: boolean } = {}): string => {
    const s = eur.format(Math.abs(cents) / 100);
    if (opts.sign && cents > 0) return `+${s}`;
    if (cents < 0) return `−${s}`;
    return s;
  };

  return {
    lang,
    locale,
    t,
    /** 12345 → "123,45 €" */
    formatMoney,
    /** Versão curta para gráficos: 1234567 → "12,3 mil €" */
    formatMoneyShort: (cents: number): string => {
      const v = cents / 100;
      if (Math.abs(v) >= 1000) return t('money.thousands', { v: decimals.format(v / 1000) });
      return t('money.units', { v: Math.round(v) });
    },
    /** cêntimos → "12,50" para preencher um campo */
    centsToInput: (cents: number): string => {
      const s = (cents / 100).toFixed(2);
      return decimalComma ? s.replace('.', ',') : s;
    },
    /** "2026-12-21" → "Hoje", "Ontem" ou "21 de dezembro" (+ ano se diferente) */
    formatDateLabel: (iso: string): string => {
      const today = todayISO();
      if (iso === today) return t('common.today');
      if (iso === addDaysISO(today, -1)) return t('common.yesterday');
      const d = fromISODate(iso);
      return (d.getFullYear() === new Date().getFullYear() ? long : longYear).format(d);
    },
    /** "2026-12-21" → "21/12/2026" (ou "21.12.2026", "2026/12/21") */
    formatDateShort: (iso: string): string => {
      const [y, m, d] = iso.split('-');
      if (lang === 'zh' || lang === 'ja') return `${y}/${m}/${d}`;
      return [d, m, y].join(lang === 'de' || lang === 'ru' ? '.' : '/');
    },
    formatDateTime: (iso: string): string => stamp.format(new Date(iso)),
    /** (2026, 11) → "Dezembro de 2026" */
    formatMonth: (year: number, month: number): string => {
      const s = monthYear.format(new Date(year, month, 1));
      return s.charAt(0).toUpperCase() + s.slice(1);
    },
    /** 11 → "dez" */
    monthShort: (month: number): string => monthOnly.format(new Date(2026, month, 1)).replace(/\.$/, ''),
    /** As categorias pré-definidas vêm em português da base de dados; as criadas pelas pessoas ficam como estão. */
    categoryName: (c: { group_id: string | null; name: string }): string => {
      const key = c.group_id === null ? CATEGORY_KEYS[c.name] : undefined;
      return key ? t(key) : c.name;
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;

/**
 * Idioma ativo para código fora dos ecrãs (erros, partilhas, diálogos).
 * Nos componentes usar sempre useI18n(), que atualiza o ecrã quando o idioma muda.
 */
let active: I18n = createI18n('pt');
export const setActiveI18n = (i: I18n) => {
  active = i;
};
export const tr = (key: Key, params?: Params) => active.t(key, params);
