import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LANGUAGES } from '@/i18n';
import { useI18n, type LangChoice } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

import { Text } from './ui';

/** Botão com globo que abre a lista de idiomas. */
export function LanguageButton() {
  const { colors } = useTheme();
  const { t, lang, choice, setChoice } = useI18n();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const options: { value: LangChoice; label: string }[] = [
    { value: 'system', label: t('lang.auto') },
    ...LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
  ];

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('lang.title')}: ${lang.toUpperCase()}`}
        testID="language-button"
        onPress={() => setOpen(true)}
        hitSlop={6}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          height: 34,
          paddingHorizontal: 12,
          marginHorizontal: 16,
          borderRadius: 999,
          backgroundColor: colors.primarySoft,
          opacity: pressed ? 0.7 : 1,
        })}>
        <Ionicons name="globe-outline" size={16} color={colors.primary} />
        <Text variant="caption" color={colors.primary} style={{ fontWeight: '700' }}>
          {lang.toUpperCase()}
        </Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: 'center', padding: 24, paddingTop: 24 + insets.top, paddingBottom: 24 + insets.bottom }}>
          <Pressable
            accessibilityLabel={t('common.cancel')}
            onPress={() => setOpen(false)}
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay }}
          />
          <View style={{ width: '100%', maxWidth: 400, maxHeight: '100%', alignSelf: 'center', borderRadius: 20, overflow: 'hidden', backgroundColor: colors.card }}>
            <Text variant="h2" style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 10 }}>
              {t('lang.title')}
            </Text>
            <ScrollView style={{ flexShrink: 1 }}>
              {options.map((o) => {
                const on = o.value === choice;
                return (
                  <Pressable
                    key={o.value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    testID={`language-${o.value}`}
                    onPress={() => {
                      setOpen(false);
                      setChoice(o.value);
                    }}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      minHeight: 48,
                      paddingHorizontal: 20,
                      paddingVertical: 8,
                      backgroundColor: on ? colors.primarySoft : pressed ? colors.cardAlt : 'transparent',
                    })}>
                    <Text style={{ flex: 1, fontSize: 16, fontWeight: on ? '700' : '500' }} color={on ? colors.primary : colors.text}>
                      {o.label}
                    </Text>
                    {on && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}
