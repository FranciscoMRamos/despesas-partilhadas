import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, View } from 'react-native';

import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

import type { IconName } from './ui';

export const GROUP_ICONS: IconName[] = [
  'home', 'heart', 'airplane', 'gift', 'sunny', 'people', 'restaurant', 'wallet',
  'car', 'beer', 'cart', 'school', 'paw', 'football', 'musical-notes', 'briefcase',
];

export const PALETTE = ['#4F7CAC', '#3F5BD8', '#7A6BC9', '#B06AB3', '#D97A9B', '#C85C6C', '#D08A4E', '#C9A227', '#5BA67D', '#4FA387', '#4A9FBF', '#64748B'];

export function IconPicker({ value, color, onChange }: { value: string; color: string; onChange: (v: IconName) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {GROUP_ICONS.map((ic) => {
        const sel = ic === value;
        return (
          <Pressable
            key={ic}
            accessibilityLabel={ic}
            onPress={() => onChange(ic)}
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: sel ? color : colors.card,
              borderWidth: 1,
              borderColor: sel ? color : colors.border,
            }}>
            <Ionicons name={ic} size={22} color={sel ? '#fff' : color} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {PALETTE.map((c) => (
        <Pressable
          key={c}
          accessibilityLabel={`${t('common.color')} ${c}`}
          onPress={() => onChange(c)}
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: c,
            borderWidth: 3,
            borderColor: c === value ? colors.text : 'transparent',
          }}
        />
      ))}
    </View>
  );
}
