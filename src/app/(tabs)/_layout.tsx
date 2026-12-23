import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageButton } from '@/components/language-button';
import type { IconName } from '@/components/ui';
import { PENDING_INVITE_KEY } from '@/lib/config';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  // se a pessoa abriu um link de convite antes de entrar, continua agora
  useEffect(() => {
    AsyncStorage.getItem(PENDING_INVITE_KEY)
      .then((token) => {
        if (token) {
          AsyncStorage.removeItem(PENDING_INVITE_KEY).catch(() => {});
          router.push(`/invite/${token}`);
        }
      })
      .catch(() => {});
  }, []);

  const icon = (name: IconName, outline: IconName) =>
    function TabIcon({ color, focused }: { color: unknown; focused: boolean }) {
      return <Ionicons name={focused ? name : outline} size={23} color={color as string} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 20 },
        headerTitleAlign: 'left',
        headerRight: () => <LanguageButton />,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.faint,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 62 + insets.bottom,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tab.home'), tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="groups" options={{ title: t('tab.groups'), tabBarIcon: icon('wallet', 'wallet-outline') }} />
      <Tabs.Screen
        name="add"
        options={{
          title: t('common.add'),
          tabBarLabel: () => null,
          tabBarAccessibilityLabel: t('exp.add'),
          tabBarButton: () => (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-start' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('exp.add')}
                onPress={() => router.push('/expense/new')}
                style={({ pressed }) => ({
                  width: 56,
                  height: 56,
                  borderRadius: 20,
                  marginTop: -14,
                  backgroundColor: colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  shadowColor: colors.primary,
                  shadowOpacity: 0.35,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 6,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                })}>
                <Ionicons name="add" size={32} color={colors.onPrimary} />
              </Pressable>
            </View>
          ),
        }}
      />
      <Tabs.Screen name="stats" options={{ title: t('tab.stats'), tabBarIcon: icon('pie-chart', 'pie-chart-outline') }} />
      <Tabs.Screen name="profile" options={{ title: t('tab.profile'), tabBarIcon: icon('person-circle', 'person-circle-outline') }} />
    </Tabs>
  );
}
