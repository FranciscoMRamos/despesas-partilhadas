import { describe, expect, it } from 'vitest';

import { DICTS, LANGUAGES, createI18n, pickLanguage, pluralIndex, translate, type Key, type Lang } from '../src/i18n';
import { parseAmount, parseDateInput } from '../src/lib/format';

const params = (s: string) => Array.from(new Set(s.match(/\{\w+\}/g) ?? [])).sort();
const FORMS: Record<Lang, number> = { pt: 2, en: 2, es: 2, fr: 2, it: 2, de: 2, zh: 1, ja: 1, ru: 3 };

describe('idioma do dispositivo', () => {
  it.each([
    [['pt-PT'], 'pt'], [['pt-BR'], 'pt'], [['en-US'], 'en'], [['es-MX'], 'es'], [['fr-CA'], 'fr'], [['it-IT'], 'it'],
    [['de-AT'], 'de'], [['zh-Hans-CN'], 'zh'], [['zh-Hant-TW'], 'zh'], [['ja-JP'], 'ja'], [['ru_RU'], 'ru'],
    [['nl-NL', 'fr-BE'], 'fr'], // usa o segundo idioma do telemóvel se o primeiro não existir
    [['nl-NL'], 'en'], [[], 'en'], [[null, undefined, ''], 'en'], [['constructor'], 'en'],
  ])('%j → %s', (tags, lang) => {
    expect(pickLanguage(tags)).toBe(lang);
  });
});

describe.each(LANGUAGES.map((l) => l.code))('traduções: %s', (lang) => {
  const keys = Object.keys(DICTS.pt) as Key[];
  it('tem todos os textos, com os mesmos parâmetros e o número certo de plurais', () => {
    expect(Object.keys(DICTS[lang]).sort()).toEqual([...keys].sort());
    for (const k of keys) {
      const ref = DICTS.pt[k].split('|');
      const forms = DICTS[lang][k].split('|');
      expect(forms.length, k).toBe(ref.length > 1 ? FORMS[lang] : 1);
      for (const f of forms) {
        expect(f.trim(), k).not.toBe('');
        expect(params(f), k).toEqual(params(ref[0]));
      }
    }
  });
  it('o que a app escreve nos campos é lido de volta sem erros', () => {
    const i = createI18n(lang);
    for (const c of [1, 50, 1250, 123456]) expect(parseAmount(i.centsToInput(c))).toBe(c);
    for (const d of ['2026-12-21', '2024-02-29']) expect(parseDateInput(i.formatDateShort(d))).toBe(d);
  });
});

describe('textos', () => {
  it('plurais em russo', () => {
    expect([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 111].map((n) => pluralIndex('ru', n))).toEqual([0, 1, 1, 2, 2, 2, 2, 0, 1, 2, 2]);
  });
  it('substitui parâmetros sem interpretar o que as pessoas escrevem', () => {
    expect(translate('pt', 'exp.paid', { name: '$& {n} | X' })).toBe('$& {n} | X pagou');
  });
  it('valores em português mantêm-se iguais', () => {
    const s = (x: string) => x.replace(/[\u00a0\u202f]/g, ' ');
    const i = createI18n('pt');
    expect(s(i.formatMoney(12345))).toBe('123,45 €');
    expect(s(i.formatMoney(5000, { sign: true }))).toBe('+50,00 €');
    expect(s(i.formatMoney(-5000))).toBe('−50,00 €');
    expect(s(i.formatMoneyShort(1234567))).toBe('12,3 mil €');
  });
  it('só traduz as categorias pré-definidas', () => {
    const i = createI18n('en');
    expect(i.categoryName({ group_id: null, name: 'Saúde' })).toBe('Health');
    expect(i.categoryName({ group_id: 'g1', name: 'Saúde' })).toBe('Saúde');
  });
});
