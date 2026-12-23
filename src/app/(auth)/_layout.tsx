import { Stack } from 'expo-router';

import { LanguageButton } from '@/components/language-button';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function AuthLayout() {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerRight: () => <LanguageButton />,
        contentStyle: { backgroundColor: colors.bg },
      }}>
      <Stack.Screen name="sign-in" options={{ headerShown: false, title: t('auth.signIn') }} />
      <Stack.Screen name="sign-up" options={{ title: t('auth.signUp') }} />
      <Stack.Screen name="forgot-password" options={{ title: t('auth.recoverTitle') }} />
    </Stack>
  );
}
