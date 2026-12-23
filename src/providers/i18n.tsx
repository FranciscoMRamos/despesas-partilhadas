import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocales } from 'expo-localization';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { createI18n, isLang, pickLanguage, setActiveI18n, type I18n, type Lang } from '@/i18n';

/** 'system' = seguir o idioma do telemóvel (ou do navegador). */
export type LangChoice = Lang | 'system';

interface I18nState extends I18n {
  choice: LangChoice;
  setChoice: (c: LangChoice) => void;
}

const KEY = 'language';
const I18nContext = createContext<I18nState | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const locales = useLocales();
  // null enquanto a escolha guardada não foi lida, para a app nunca aparecer no idioma errado
  const [choice, setChoiceState] = useState<LangChoice | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setChoiceState(isLang(v) ? v : 'system'))
      .catch(() => setChoiceState('system'));
  }, []);

  const lang = choice && choice !== 'system' ? choice : pickLanguage(locales.map((l) => l.languageTag));

  const value = useMemo<I18nState>(() => {
    const i18n = createI18n(lang);
    return {
      ...i18n,
      choice: choice ?? 'system',
      setChoice: (c) => {
        setChoiceState(c);
        AsyncStorage.setItem(KEY, c).catch(() => {});
      },
    };
  }, [lang, choice]);

  useEffect(() => {
    setActiveI18n(value);
    if (Platform.OS === 'web') document.documentElement.lang = value.locale;
  }, [value]);

  if (choice === null) return null;
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nState {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n fora do I18nProvider');
  return v;
}
